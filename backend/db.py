
import os
from pathlib import Path
from dotenv import load_dotenv
from datetime import datetime, timezone

from pymongo import MongoClient, DESCENDING
from bson.objectid import ObjectId

# env-setup 
BASE_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BASE_DIR / ".env"

load_dotenv(ENV_PATH)

MONGO_URI = os.getenv("MONGO_URI")
MONGO_DB_NAME = os.getenv("MONGO_DB_NAME", "study-companion")



_client = MongoClient(MONGO_URI)
_db = _client[MONGO_DB_NAME]

users = _db["users"]
chat_sessions = _db["sessions"]        # Q&A history (was "sessions" table)
study_plans = _db["study_plans"]
quiz_results = _db["quiz_results"]


def init_db():
    """Create indexes (the Mongo equivalent of the old CREATE TABLE calls)."""
    users.create_index("email", unique=True)
    chat_sessions.create_index([("user_id", 1), ("created_at", -1)])
    study_plans.create_index([("user_id", 1), ("created_at", -1)])
    quiz_results.create_index([("user_id", 1), ("created_at", -1)])


def now():
    return datetime.now(timezone.utc)


def oid(id_str):
    """Safely convert a string id coming from the session/JSON into an ObjectId."""
    try:
        return ObjectId(id_str)
    except Exception:
        return None


def user_to_public(user):
    """Shape a user document for the frontend (never leak password_hash)."""
    if not user:
        return None
    return {
        "id": str(user["_id"]),
        "full_name": user.get("full_name"),
        "email": user.get("email"),
        "has_seen_onboarding": bool(user.get("has_seen_onboarding", False)),
        "has_seen_security_notice": bool(user.get("has_seen_security_notice", False)),
        "created_at": user.get("created_at").isoformat() if user.get("created_at") else None,
    }


# ─── USERS ──────────────────────────────────────────────────────────────

def find_user_by_email(email):
    return users.find_one({"email": email})


def find_user_by_id(user_id):
    _id = oid(user_id)
    if not _id:
        return None
    return users.find_one({"_id": _id})


def create_user(full_name, email, password_hash):
    doc = {
        "full_name": full_name,
        "email": email,
        "password_hash": password_hash,
        "has_seen_onboarding": False,
        "has_seen_security_notice": False,
        "created_at": now(),
    }
    result = users.insert_one(doc)
    return str(result.inserted_id)


def update_user_name(user_id, full_name):
    users.update_one({"_id": oid(user_id)}, {"$set": {"full_name": full_name}})


def update_user_email(user_id, email):
    users.update_one({"_id": oid(user_id)}, {"$set": {"email": email}})


def update_user_password(user_id, password_hash):
    users.update_one({"_id": oid(user_id)}, {"$set": {"password_hash": password_hash}})


def mark_onboarding_seen(user_id):
    users.update_one({"_id": oid(user_id)}, {"$set": {"has_seen_onboarding": True}})


def mark_security_notice_seen(user_id):
    users.update_one({"_id": oid(user_id)}, {"$set": {"has_seen_security_notice": True}})


# ─── CHAT SESSIONS (Q&A HISTORY) ───────────────────────────────────────

def save_chat_session(user_id, question, response):
    chat_sessions.insert_one({
        "user_id": user_id,
        "question": question,
        "response": response,
        "created_at": now(),
    })


def get_chat_history(user_id, limit=20):
    rows = list(
        chat_sessions.find({"user_id": user_id})
        .sort("created_at", DESCENDING)
        .limit(limit)
    )
    rows.reverse()  # oldest first, same as original
    return [{"question": r["question"], "response": r["response"]} for r in rows]


def clear_chat_history(user_id):
    chat_sessions.delete_many({"user_id": user_id})


# ─── STUDY PLANS ────────────────────────────────────────────────────────

def save_study_plan(user_id, subjects, hours_per_day, plan_content):
    study_plans.insert_one({
        "user_id": user_id,
        "subjects": subjects,
        "hours_per_day": int(hours_per_day),
        "plan_content": plan_content,
        "created_at": now(),
    })


# ─── QUIZ RESULTS ───────────────────────────────────────────────────────

def save_quiz_result(user_id, topic, level, score, total):
    quiz_results.insert_one({
        "user_id": user_id,
        "topic": topic,
        "level": level,
        "score": int(score),
        "total": int(total),
        "created_at": now(),
    })


# ─── AGGREGATE STATS (mirrors get_user_stats in the old app.py) ────────

def get_user_stats(user_id):
    total_questions = chat_sessions.count_documents({"user_id": user_id})
    total_plans = study_plans.count_documents({"user_id": user_id})

    # Group chat sessions by day, last 7 distinct days, newest first.
    pipeline = [
        {"$match": {"user_id": user_id}},
        {
            "$group": {
                "_id": {
                    "$dateToString": {"format": "%Y-%m-%d", "date": "$created_at"}
                },
                "count": {"$sum": 1},
            }
        },
        {"$sort": {"_id": -1}},
        {"$limit": 7},
    ]
    recent_sessions = [
        {"date": r["_id"], "count": r["count"]} for r in chat_sessions.aggregate(pipeline)
    ]

    total_quizzes = quiz_results.count_documents({"user_id": user_id})

    quiz_docs = list(quiz_results.find({"user_id": user_id}))
    if quiz_docs:
        avg_score = round(
            sum((q["score"] / q["total"]) * 100 for q in quiz_docs if q.get("total")) / len(quiz_docs)
        )
    else:
        avg_score = 0

    recent_quizzes_docs = list(
        quiz_results.find({"user_id": user_id}).sort("created_at", DESCENDING).limit(5)
    )
    recent_quizzes = [
        {
            "topic": q["topic"],
            "level": q["level"],
            "score": q["score"],
            "total": q["total"],
            "created_at": q["created_at"].isoformat(),
        }
        for q in recent_quizzes_docs
    ]

    plan_docs = list(
        study_plans.find({"user_id": user_id}).sort("created_at", DESCENDING).limit(10)
    )
    study_plan_history = [
        {
            "subjects": p["subjects"],
            "hours_per_day": p["hours_per_day"],
            "plan_content": p["plan_content"],
            "created_at": p["created_at"].isoformat(),
        }
        for p in plan_docs
    ]

    return {
        "total_questions": total_questions,
        "total_plans": total_plans,
        "recent_sessions": recent_sessions,
        "total_quizzes": total_quizzes,
        "avg_score": avg_score,
        "recent_quizzes": recent_quizzes,
        "study_plan_history": study_plan_history,
    }
