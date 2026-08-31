from flask import Flask, request, session, jsonify, Response
from flask_cors import CORS
import hashlib
import os
import re
import json
import base64
from io import BytesIO
from groq import Groq
import markdown as md_lib
from dotenv import load_dotenv
from pathlib import Path

# Optional document readers used only by the chat file-upload feature.
try:
    from pypdf import PdfReader
except ImportError:
    PdfReader = None

try:
    from docx import Document
except ImportError:
    Document = None

try:
    from openpyxl import load_workbook
except ImportError:
    load_workbook = None

try:
    from pptx import Presentation
except ImportError:
    Presentation = None

try:
    import fitz  # PyMuPDF - used for scanned/image-only PDFs
except ImportError:
    fitz = None


import db


BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "studycompanion_secret_key_2026")
app.config["MAX_CONTENT_LENGTH"] = 50 * 1024 * 1024



# Allow the React dev/build frontend (separate origin) to call this API
# with cookies attached (Flask session auth, same as the original app).
FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN")
CORS(app, supports_credentials=True, origins=[FRONTEND_ORIGIN])

app.config.update(
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE", "false").lower() == "true",
)

# ─── HELPER FUNCTIONS (unchanged from the original app.py) ────────────────

def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()


def render_markdown(text):
    """Convert markdown text to safe HTML."""
    return md_lib.markdown(text, extensions=['nl2br', 'fenced_code'])


def call_ai_api(messages):
    """Normal chat AI call. Keeps the existing Compound model for chat."""
    try:
        client = Groq(api_key=os.environ.get("GROQ_API_KEY"))
        chat_completion = client.chat.completions.create(
            messages=messages,
            model="groq/compound",
        )
        return chat_completion.choices[0].message.content
    except Exception as e:
        return f"Error: {str(e)}"


def call_document_ai(messages):
    """
    AI call used only for extracted document text.

    Documents are processed with a normal text model instead of
    groq/compound. This avoids the large-request problem that can
    occur when a PDF/PPT is converted to a large text prompt.
    """
    client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

    completion = client.chat.completions.create(
        model=DOCUMENT_MODEL,
        messages=messages,
        max_completion_tokens=4096,
    )

    return completion.choices[0].message.content


# ─── CHAT FILE INPUT HELPERS ───────────────────────────────────────────────

ALLOWED_CHAT_EXTENSIONS = {
    ".pdf", ".docx", ".txt", ".md", ".csv",
    ".xlsx", ".xls", ".pptx", ".png", ".jpg", ".jpeg", ".webp", ".gif"
}

MAX_CHAT_FILE_SIZE = 50 * 1024 * 1024

# Use a standard text model for documents.
# Do not use groq/compound for large extracted document text.
DOCUMENT_MODEL = "qwen/qwen3.6-27b"

VISION_MODEL = "qwen/qwen3.6-27b"


def _decode_text_file(raw):
    return raw.decode("utf-8", errors="replace")


def extract_document_text(file_bytes, extension):
    """Extract readable text from common document formats."""
    if extension in {".txt", ".md", ".csv"}:
        return _decode_text_file(file_bytes)

    if extension == ".pdf":
        if PdfReader is None:
            raise RuntimeError(
                "PDF support is not installed. Run: pip install pypdf"
            )

        reader = PdfReader(BytesIO(file_bytes))
        pages = []

        for page in reader.pages:
            text = page.extract_text() or ""
            if text.strip():
                pages.append(text)

        text = "\n\n".join(pages).strip()

        # Scanned/image-only PDF: use Groq vision.
        if not text and fitz is not None:
            return None

        return text

    if extension == ".docx":
        if Document is None:
            raise RuntimeError(
                "Word support is not installed. Run: pip install python-docx"
            )

        doc = Document(BytesIO(file_bytes))
        parts = [p.text for p in doc.paragraphs if p.text.strip()]

        # Include text from tables too.
        for table in doc.tables:
            for row in table.rows:
                parts.append(
                    " | ".join(
                        cell.text.strip()
                        for cell in row.cells
                    )
                )

        return "\n".join(parts).strip()

    if extension in {".xlsx", ".xls"}:
        if load_workbook is None:
            raise RuntimeError(
                "Excel support is not installed. Run: pip install openpyxl"
            )

        # openpyxl does not read old .xls files.
        if extension == ".xls":
            raise RuntimeError(
                "Legacy .xls files are not supported. "
                "Please save the file as .xlsx."
            )

        workbook = load_workbook(
            BytesIO(file_bytes),
            read_only=True,
            data_only=True,
        )

        parts = []

        for sheet in workbook.worksheets:
            parts.append(f"## Sheet: {sheet.title}")

            for row in sheet.iter_rows(values_only=True):
                values = [
                    str(value).strip()
                    for value in row
                    if value is not None
                    and str(value).strip()
                ]

                if values:
                    parts.append(" | ".join(values))

        return "\n".join(parts).strip()

    if extension == ".pptx":
        if Presentation is None:
            raise RuntimeError(
                "PowerPoint support is not installed. "
                "Run: pip install python-pptx"
            )

        presentation = Presentation(BytesIO(file_bytes))
        parts = []

        for slide_number, slide in enumerate(
            presentation.slides,
            start=1
        ):
            slide_text = []

            for shape in slide.shapes:
                if hasattr(shape, "text") and shape.text.strip():
                    slide_text.append(shape.text.strip())

            if slide_text:
                parts.append(
                    f"## Slide {slide_number}\n"
                    + "\n".join(slide_text)
                )

        return "\n\n".join(parts).strip()

    raise ValueError(f"Unsupported file type: {extension}")


def encode_image_bytes(file_bytes, mime_type):
    encoded = base64.b64encode(file_bytes).decode("utf-8")
    return f"data:{mime_type};base64,{encoded}"


def render_pdf_pages_as_images(file_bytes, max_pages=5):
    """Render the first pages of a scanned PDF for Groq vision."""
    if fitz is None:
        raise RuntimeError(
            "Scanned PDF support is not installed. "
            "Run: pip install PyMuPDF"
        )

    pdf = fitz.open(
        stream=file_bytes,
        filetype="pdf"
    )

    images = []

    for index in range(min(len(pdf), max_pages)):
        page = pdf.load_page(index)

        pixmap = page.get_pixmap(
            matrix=fitz.Matrix(1.5, 1.5),
            alpha=False
        )

        images.append(
            ("image/jpeg", pixmap.tobytes("jpg"))
        )

    pdf.close()
    return images


def call_ai_vision_api(prompt, image_parts):
    """Send one or more local images to a Groq vision model."""
    client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

    content = [
        {
            "type": "text",
            "text": prompt
        }
    ]

    for mime_type, image_bytes in image_parts[:5]:
        content.append({
            "type": "image_url",
            "image_url": {
                "url": encode_image_bytes(
                    image_bytes,
                    mime_type
                )
            },
        })

    completion = client.chat.completions.create(
        model=VISION_MODEL,
        messages=[
            {
                "role": "user",
                "content": content
            }
        ],
        max_completion_tokens=4096,
    )

    return completion.choices[0].message.content


def _split_text_into_chunks(text, chunk_size=8000):
    """
    Split extracted document text into small pieces.

    8000 characters is intentionally conservative so each Groq
    request stays comfortably below request-size limits.
    """
    text = text.strip()

    if not text:
        return []

    chunks = []

    start = 0
    text_length = len(text)

    while start < text_length:
        end = min(start + chunk_size, text_length)

        # Try to end on a paragraph/newline instead of cutting
        # through a sentence whenever possible.
        if end < text_length:
            newline_position = text.rfind("\n", start, end)

            if newline_position > start + (chunk_size // 2):
                end = newline_position

        chunk = text[start:end].strip()

        if chunk:
            chunks.append(chunk)

        start = end

    return chunks


def summarize_document_text(text, filename, question=""):
    """
    Summarize extracted document text safely.

    Large PDFs/PPTs are NOT sent to Groq in one huge request.
    Each chunk is summarized separately and the smaller summaries
    are then combined into one final summary.
    """

    chunks = _split_text_into_chunks(
        text,
        chunk_size=8000
    )

    if not chunks:
        raise ValueError(
            "I could not extract readable text from this file."
        )

    chunk_summaries = []

    for index, chunk in enumerate(chunks, start=1):

        user_request = (
            f"\nUSER'S REQUEST:\n{question}\n"
            if question
            else ""
        )

        prompt = f"""
You are StudyCompanion, an AI study assistant for
undergraduate students.

Summarize PART {index} of the uploaded document.

DOCUMENT NAME:
{filename}
{user_request}

DOCUMENT PART:
{chunk}

INSTRUCTIONS:
- Extract the important academic information.
- Preserve definitions, formulas, facts, examples,
  terminology, and conclusions.
- Use clear headings and bullet points.
- Be concise but do not remove important information.
- Do not invent information.
- Do not mention that the document was split into parts.
"""

        try:
            summary = call_document_ai([
                {
                    "role": "system",
                    "content": (
                        "You are StudyCompanion. "
                        "Summarize educational content "
                        "accurately and clearly."
                    ),
                },
                {
                    "role": "user",
                    "content": prompt
                },
            ])
        except Exception as e:
            raise RuntimeError(
                f"Groq failed while summarizing part "
                f"{index} of {len(chunks)}: {str(e)}"
            )

        chunk_summaries.append(summary)

    # One small document does not need a second AI call.
    if len(chunk_summaries) == 1:
        return chunk_summaries[0]

    # The chunk summaries are much smaller than the original
    # document. Still cap the combined text for the final request.
    combined_summaries = "\n\n".join(
        f"SECTION {index}:\n{summary}"
        for index, summary in enumerate(
            chunk_summaries,
            start=1
        )
    )

    combined_summaries = combined_summaries[:50000]

    user_request = (
        f"\nUSER'S REQUEST:\n{question}\n"
        if question
        else ""
    )

    final_prompt = f"""
You are StudyCompanion.

Create one final, coherent, student-friendly summary
of the uploaded document using the section summaries below.

DOCUMENT:
{filename}
{user_request}

SECTION SUMMARIES:
{combined_summaries}

FINAL SUMMARY REQUIREMENTS:
- Combine the sections into one logical summary.
- Remove repeated information.
- Use clear headings and bullet points.
- Preserve important definitions.
- Preserve important formulas.
- Preserve important facts and examples.
- Preserve important conclusions.
- Highlight the key points an undergraduate student
  should study.
- Do not invent information.
- Make the final answer substantially shorter
  than the original document.
"""

    try:
        return call_document_ai([
            {
                "role": "system",
                "content": (
                    "You are StudyCompanion. "
                    "Create accurate, structured, "
                    "student-friendly summaries."
                ),
            },
            {
                "role": "user",
                "content": final_prompt
            },
        ])
    except Exception as e:
        raise RuntimeError(
            f"Groq failed while creating the final summary: {str(e)}"
        )


def summarize_uploaded_file(file_storage, question=""):
    """Extract/understand the uploaded file and return an AI-generated summary."""

    filename = file_storage.filename or "uploaded file"
    extension = Path(filename).suffix.lower()

    if extension not in ALLOWED_CHAT_EXTENSIONS:
        allowed = ", ".join(sorted(ALLOWED_CHAT_EXTENSIONS))

        raise ValueError(
            f"Unsupported file type '{extension or 'unknown'}'. "
            f"Supported types: {allowed}"
        )

    file_bytes = file_storage.read()

    if not file_bytes:
        raise ValueError("The uploaded file is empty.")

    if len(file_bytes) > MAX_CHAT_FILE_SIZE:
        raise ValueError(
            "File is too large. Maximum upload size is 50 MB."
        )

    image_extensions = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".webp": "image/webp",
        ".gif": "image/gif",
    }

    # ─────────────────────────────────────────
    # IMAGE → VISION
    # ─────────────────────────────────────────

    if extension in image_extensions:

        prompt = f"""
You are StudyCompanion. Analyze the uploaded image
and provide a useful, student-friendly summary.

{
    ("The user specifically asked: " + question)
    if question
    else "Summarize all important information visible in the image."
}

If the image contains notes, a page from a book,
a diagram, a table, code, or handwritten/printed
study material, extract the important information
and organize it clearly.

Do not invent information that is not visible.
"""

        return call_ai_vision_api(
            prompt,
            [
                (
                    image_extensions[extension],
                    file_bytes
                )
            ],
        )

    # ─────────────────────────────────────────
    # TEXT DOCUMENT → EXTRACT
    # ─────────────────────────────────────────

    extracted_text = extract_document_text(
        file_bytes,
        extension
    )

    # ─────────────────────────────────────────
    # SCANNED PDF → VISION
    # ─────────────────────────────────────────

    if extension == ".pdf" and extracted_text is None:

        prompt = f"""
You are StudyCompanion. Summarize the uploaded
scanned PDF for an undergraduate student.

{
    ("The user specifically asked: " + question)
    if question
    else "Create a clear summary of the document."
}

Read the visible pages carefully.

Extract:
- headings
- key concepts
- definitions
- important facts
- formulas
- examples
- conclusions
- important information from tables
- important information from diagrams

Do not invent missing information.
"""

        return call_ai_vision_api(
            prompt,
            render_pdf_pages_as_images(
                file_bytes,
                max_pages=5
            ),
        )

    if not extracted_text:
        raise ValueError(
            "I could not extract readable text from this file."
        )

    # ─────────────────────────────────────────
    # PDF / PPTX / DOCX / XLSX / TXT → CHUNKING
    # ─────────────────────────────────────────

    return summarize_document_text(
        extracted_text,
        filename,
        question
    )


def save_session(user_id, question, response):
    db.save_chat_session(user_id, question, response)


def get_chat_history(user_id, limit=20):
    return db.get_chat_history(user_id, limit=limit)


def get_user_stats(user_id):
    return db.get_user_stats(user_id)


def login_required():
    return "user_id" in session


# ─── AUTH ROUTES ───────────────────────────────────────────────────────────

@app.route("/api/register", methods=["POST"])
def register():
    data = request.get_json(force=True, silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not full_name or not email or not password:
        return jsonify({"error": "All fields are required."}), 400

    if db.find_user_by_email(email):
        return jsonify({"error": "This email is already registered."}), 400

    db.create_user(full_name, email, hash_password(password))
    # Flag so login knows this is a brand new user
    session["show_onboarding"] = True
    return jsonify({"ok": True})


@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json(force=True, silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    user = db.find_user_by_email(email)
    if user and user["password_hash"] == hash_password(password):
        session["user_id"] = str(user["_id"])
        session["user_name"] = user["full_name"]

        show_onboarding = bool(session.get("show_onboarding") or not user.get("has_seen_onboarding"))
        session["show_onboarding"] = show_onboarding

        return jsonify({"ok": True, "user": db.user_to_public(user)})

    return jsonify({"error": "Invalid email or password."}), 401


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"ok": True})


@app.route("/api/me")
def me():
    if not login_required():
        return jsonify({"user": None})
    user = db.find_user_by_id(session["user_id"])
    if not user:
        session.clear()
        return jsonify({"user": None})
    return jsonify({"user": db.user_to_public(user)})


# ─── DASHBOARD ──────────────────────────────────────────────────────────

@app.route("/api/dashboard")
def dashboard():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401

    stats = get_user_stats(session["user_id"])
    show_onboarding = session.pop("show_onboarding", False)

    user = db.find_user_by_id(session["user_id"])
    show_security_notice = not user.get("has_seen_security_notice") if user else False

    return jsonify({
        "user_name": session["user_name"],
        "stats": stats,
        "show_onboarding": show_onboarding,
        "show_security_notice": show_security_notice,
    })


@app.route("/api/dismiss-security-notice", methods=["POST"])
def dismiss_security_notice():
    if "user_id" in session:
        db.mark_security_notice_seen(session["user_id"])
    return jsonify({"ok": True})


@app.route("/api/dismiss-onboarding", methods=["POST"])
def dismiss_onboarding():
    if "user_id" in session:
        db.mark_onboarding_seen(session["user_id"])
    return jsonify({"ok": True})


# ─── CHAT / AI ASSISTANT ────────────────────────────────────────────────

@app.route("/api/chat/history")
def chat_history_route():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401
    history = get_chat_history(session["user_id"], limit=20)
    return jsonify({"user_name": session["user_name"], "history": history})


@app.route("/api/ask", methods=["POST"])
def ask():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401

    uploaded_file = None

    if request.content_type and request.content_type.startswith("multipart/form-data"):
        uploaded_file = request.files.get("file")

        question = (request.form.get("question") or "").strip()

        history_raw = request.form.get("history", "[]")

        try:
            frontend_history = json.loads(history_raw)
        except (TypeError, json.JSONDecodeError):
            frontend_history = []

    else:
        data = request.get_json(force=True, silent=True) or {}

        question = (data.get("question") or "").strip()
        frontend_history = data.get("history", [])

    # ─────────────────────────────────────────
    # FILE UPLOAD
    # ─────────────────────────────────────────

    if uploaded_file and uploaded_file.filename:

        try:
            response = summarize_uploaded_file(
                uploaded_file,
                question
            )

            filename = uploaded_file.filename

            saved_question = (
                question
                or f"Summarize this document: {filename}"
            )

            save_session(
                session["user_id"],
                saved_question,
                response
            )

            response_html = render_markdown(response)

            return jsonify({
                "response": response,
                "response_html": response_html,
                "file_name": filename,
            })

        except (ValueError, RuntimeError) as e:
            return jsonify({
                "error": str(e)
            }), 400

        except Exception as e:
            app.logger.exception(
                "File summarization failed"
            )

            return jsonify({
                "error": f"Failed to process the uploaded file: {str(e)}"
            }), 500

    # ─────────────────────────────────────────
    # NORMAL CHAT
    # ─────────────────────────────────────────

    if not question:
        return jsonify({
            "error": "No question provided"
        }), 400

    messages = [
        {
            "role": "system",
            "content": (
                "You are StudyCompanion, a helpful AI study "
                "assistant for undergraduate students. "
                "Answer academic questions clearly, simply, "
                "and helpfully. Keep responses concise and "
                "easy to understand. Always remember the "
                "context of the conversation."
            ),
        }
    ]

    db_history = get_chat_history(
        session["user_id"],
        limit=20
    )

    for entry in db_history:
        messages.append({
            "role": "user",
            "content": entry["question"]
        })

        messages.append({
            "role": "assistant",
            "content": entry["response"]
        })

    for entry in frontend_history:
        if not any(
            d["question"] == entry["question"]
            for d in db_history
        ):
            messages.append({
                "role": "user",
                "content": entry["question"]
            })

            messages.append({
                "role": "assistant",
                "content": entry["response"]
            })

    messages.append({
        "role": "user",
        "content": question
    })

    response = call_ai_api(messages)

    save_session(
        session["user_id"],
        question,
        response
    )

    response_html = render_markdown(response)

    return jsonify({
        "response": response,
        "response_html": response_html
    })


@app.route("/api/clear-chat", methods=["POST"])
def clear_chat():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401
    db.clear_chat_history(session["user_id"])
    return jsonify({"ok": True})


# ─── STUDY PLAN ─────────────────────────────────────────────────────────

@app.route("/api/study-plan", methods=["GET", "POST"])
def study_plan():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401

    if request.method == "GET":
        return jsonify({"user_name": session["user_name"]})

    data = request.get_json(force=True, silent=True) or {}
    subjects = (data.get("subjects") or "").strip()
    priority = data.get("priority", "balanced")
    notes = (data.get("notes") or "").strip()
    # schedule: [{ day, start, end }, ...] for the days the user picked
    schedule = data.get("schedule", [])

    days_order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    schedule_by_day = {item.get("day"): item for item in schedule if item.get("day")}

    schedule_lines = []
    total_hours = 0

    for day in days_order:
        item = schedule_by_day.get(day)
        if not item:
            continue
        start = item.get("start", "08:00")
        end = item.get("end", "10:00")
        try:
            sh, sm = map(int, start.split(":"))
            eh, em = map(int, end.split(":"))
            duration = (eh * 60 + em - sh * 60 - sm) / 60
            total_hours += duration
            schedule_lines.append(f"  - {day}: {start} to {end} ({duration:.1f} hours)")
        except Exception:
            schedule_lines.append(f"  - {day}: {start} to {end}")

    if not schedule_lines:
        return jsonify({"error": "Please select at least one study day."}), 400

    schedule_text = "\n".join(schedule_lines)

    priority_map = {
        "balanced": "Distribute time equally across all subjects.",
        "weak": "Allocate more time to subjects the student finds difficult, spread them across more sessions.",
        "exam": "Prioritise subjects with upcoming exams, giving them the most sessions this week."
    }
    priority_instruction = priority_map.get(priority, priority_map["balanced"])

    prompt = f"""Create a detailed personalised weekly study timetable for an undergraduate student.

SUBJECTS: {subjects}

AVAILABLE STUDY SCHEDULE (days and exact time windows the student is free):
{schedule_text}

STUDY PRIORITY: {priority_instruction}

{"ADDITIONAL NOTES: " + notes if notes else ""}

INSTRUCTIONS:
- Only schedule study sessions on the days and within the exact time windows listed above. Do not add sessions on other days or outside these times.
- Break each day's available time into focused study blocks (e.g. 45-60 minutes per subject with short breaks).
- Assign specific subjects to specific time slots — do not leave slots vague.
- Format the timetable clearly, day by day, showing the time, subject, and what to focus on.
- Always display times in 12-hour format with AM or PM (e.g. 6:00 PM, not 18:00).
- End with a short motivational tip for the student."""

    messages = [
        {
            "role": "system",
            "content": "You are StudyCompanion, a helpful AI study assistant for undergraduate students. Create clear, practical, and detailed study timetables that respect the student's exact available time windows."
        },
        {"role": "user", "content": prompt}
    ]
    plan = call_ai_api(messages)

    db.save_study_plan(session["user_id"], subjects, int(total_hours), plan)

    plan_html = render_markdown(plan) if plan else None
    return jsonify({"plan": plan, "plan_html": plan_html})


@app.route("/api/performance")
def performance():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401
    stats = get_user_stats(session["user_id"])
    return jsonify({"user_name": session["user_name"], "stats": stats})


# ─── QUIZ ROUTES ────────────────────────────────────────────────────────

@app.route("/api/generate-quiz", methods=["POST"])
def generate_quiz():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401

    data = request.get_json(force=True, silent=True) or {}
    topic = (data.get("topic") or "").strip()
    level = data.get("level", "High School")
    num_questions = int(data.get("num_questions", 5))

    if not topic:
        return jsonify({"error": "Please enter a topic"}), 400

    prompt = f"""Generate exactly {num_questions} multiple choice questions on the topic: "{topic}" for a {level} level student.

Return ONLY a valid JSON array with no extra text, no markdown, no explanation. Just the raw JSON array.

Format:
[
  {{
    "question": "Question text here?",
    "options": ["A. Option one", "B. Option two", "C. Option three", "D. Option four"],
    "answer": "A",
    "explanation": "Brief explanation of why A is correct."
  }}
]

Rules:
- Each question must have exactly 4 options labeled A, B, C, D
- The answer field must be just the letter: A, B, C, or D
- Questions must be relevant to {topic} at {level} level
- Make questions clear and unambiguous"""

    messages = [
        {
            "role": "system",
            "content": "You are a quiz generator. You must return only valid JSON arrays with no markdown formatting, no code blocks, no extra text. Just raw JSON."
        },
        {"role": "user", "content": prompt}
    ]

    try:
        client = Groq(api_key=os.environ.get("GROQ_API_KEY"))
        response = client.chat.completions.create(
            messages=messages,
            model="groq/compound",
        )
        raw = response.choices[0].message.content.strip()
        raw = re.sub(r"```json|```", "", raw).strip()
        questions = json.loads(raw)
        return jsonify({"questions": questions, "topic": topic, "level": level})
    except Exception as e:
        return jsonify({"error": f"Failed to generate quiz: {str(e)}"}), 500


@app.route("/api/save-quiz-result", methods=["POST"])
def save_quiz_result():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401
    data = request.get_json(force=True, silent=True) or {}
    topic = data.get("topic", "Unknown")
    level = data.get("level", "High School")
    score = int(data.get("score", 0))
    total = int(data.get("total", 0))
    db.save_quiz_result(session["user_id"], topic, level, score, total)
    return jsonify({"ok": True})


# ─── PROFILE ROUTES ─────────────────────────────────────────────────────

@app.route("/api/profile", methods=["GET"])
def profile():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401
    user = db.find_user_by_id(session["user_id"])
    return jsonify({"user_name": session["user_name"], "user": db.user_to_public(user)})


@app.route("/api/profile/update-name", methods=["POST"])
def update_name():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401
    data = request.get_json(force=True, silent=True) or {}
    new_name = (data.get("full_name") or "").strip()
    if not new_name:
        return jsonify({"error": "Name cannot be empty."}), 400
    db.update_user_name(session["user_id"], new_name)
    session["user_name"] = new_name
    user = db.find_user_by_id(session["user_id"])
    return jsonify({"success": "Your name has been updated successfully.", "user": db.user_to_public(user)})


@app.route("/api/profile/update-email", methods=["POST"])
def update_email():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401
    data = request.get_json(force=True, silent=True) or {}
    new_email = (data.get("email") or "").strip().lower()
    if not new_email:
        return jsonify({"error": "Email cannot be empty."}), 400

    existing = db.find_user_by_email(new_email)
    if existing and str(existing["_id"]) != session["user_id"]:
        return jsonify({"error": "That email address is already used by another account."}), 400

    db.update_user_email(session["user_id"], new_email)
    user = db.find_user_by_id(session["user_id"])
    return jsonify({"success": "Your email has been updated successfully.", "user": db.user_to_public(user)})


@app.route("/api/profile/update-password", methods=["POST"])
def update_password():
    if not login_required():
        return jsonify({"error": "Not logged in"}), 401
    data = request.get_json(force=True, silent=True) or {}
    current_password = data.get("current_password") or ""
    new_password = data.get("new_password") or ""
    confirm_password = data.get("confirm_password") or ""

    if not current_password or not new_password or not confirm_password:
        return jsonify({"error": "All password fields are required."}), 400
    if new_password != confirm_password:
        return jsonify({"error": "New password and confirmation do not match."}), 400
    if len(new_password) < 6:
        return jsonify({"error": "New password must be at least 6 characters."}), 400

    user = db.find_user_by_id(session["user_id"])
    if not user or user["password_hash"] != hash_password(current_password):
        return jsonify({"error": "Your current password is incorrect."}), 400

    db.update_user_password(session["user_id"], hash_password(new_password))
    return jsonify({"success": "Your password has been changed successfully."})


# ─── PWA ROUTES ─────────────────────────────────────────────────────────

@app.route("/manifest.json")
def manifest():
    return app.send_static_file("manifest.json")


@app.route("/service_worker.js")
def service_worker():
    sw_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", "service_worker.js")
    with open(sw_path, 'r') as f:
        content = f.read()
    return Response(content, mimetype='application/javascript')


# ─── ERROR HANDLERS ─────────────────────────────────────────────────────

@app.errorhandler(404)
def page_not_found(e):
    return jsonify({"error": "Not found"}), 404


@app.errorhandler(500)
def internal_server_error(e):
    return jsonify({"error": "Internal server error"}), 500


@app.errorhandler(413)
def request_entity_too_large(error):
    return jsonify({
        "error": "Uploaded file is too large."
    }), 413


# ─── RUN APP ────────────────────────────────────────────────────────────

if __name__ == "__main__":
    db.init_db()
    app.run(debug=True, port=5000)
