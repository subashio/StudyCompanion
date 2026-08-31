# StudyCompanion — React + Tailwind/shadcn frontend, Flask + MongoDB backend

This is StudyCompanion rebuilt with:

- **Frontend:** React (Vite) + Tailwind CSS + shadcn-style components (was: server-rendered HTML/CSS/JS)
- **Backend:** Flask + MongoDB via `pymongo` (was: Flask + SQLite) — all business logic, AI prompts,
  and the Groq API integration are unchanged from the original app; only the storage layer and the
  route response format changed (JSON API instead of server-rendered templates, which React needs).

```
StudyCompanion-react-mongo/
├── backend/            Flask JSON API (MongoDB)
│   ├── app.py
│   ├── db.py
│   ├── requirements.txt
│   ├── .env.example
│   └── static/          favicons, manifest, service worker
└── frontend/            React + Vite + Tailwind + shadcn
    ├── src/
    │   ├── pages/        Login, Register, Dashboard, Chat, StudyPlan, Quiz, Performance, Profile
    │   ├── components/   Navbar, ProtectedRoute, ui/* (shadcn primitives), modals
    │   ├── context/       AuthContext
    │   └── lib/           api client, utils
    └── package.json
```

## 1. Backend setup

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # then edit .env with your real values
```

Edit `.env`:

```
SECRET_KEY=change_this_to_something_random
GROQ_API_KEY=your_groq_api_key_here
MONGO_URI=mongodb://localhost:27017      # or your MongoDB Atlas connection string
MONGO_DB_NAME=studycompanion
FRONTEND_ORIGIN=http://localhost:5173    # your React dev server origin
COOKIE_SECURE=false                      # set to true once served over HTTPS in production
```

You need a running MongoDB instance — either locally (`mongod`) or a free
[MongoDB Atlas](https://www.mongodb.com/atlas) cluster (just paste its connection string into `MONGO_URI`).

Run the backend:

```bash
python app.py
```

It starts on `http://localhost:5000` and exposes JSON endpoints under `/api/...`
(e.g. `/api/login`, `/api/dashboard`, `/api/ask`, `/api/generate-quiz`, etc.) — the same
routes and logic as the original `app.py`, just returning JSON instead of rendering Jinja templates,
and reading/writing MongoDB instead of the `studycompanion.db` SQLite file.

## 2. Frontend setup

```bash
cd frontend
npm install
npm run dev
```

Opens at `http://localhost:5173`. In development, Vite proxies any request to `/api/*` straight
to the Flask backend on port 5000 (see `vite.config.js`), and the Flask session cookie is sent
with `withCredentials: true` in `src/lib/api.js`, so login/session auth works exactly like the
original cookie-based Flask app — just across two dev servers instead of one.

## 3. Production build

```bash
cd frontend
npm run build          # outputs static files to frontend/dist
```

Deploy `frontend/dist` behind any static host (Vercel, Netlify, Nginx, etc.), and deploy
`backend/` behind any WSGI server (gunicorn, uwsgi, Passenger, etc.). Set `VITE_API_BASE_URL`
(an env var read in `src/lib/api.js`) to your deployed backend's URL, e.g.:

```bash
VITE_API_BASE_URL=https://api.yourdomain.com/api npm run build
```

And on the backend, set `FRONTEND_ORIGIN` to your deployed frontend's origin so CORS allows it,
and `COOKIE_SECURE=true` since production should be served over HTTPS.

## What changed vs. the original app

| Area                                                | Original                                                     | This version                                                                                                                                                                |
| --------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database                                            | SQLite (`sqlite3`, `studycompanion.db`)                      | MongoDB (`pymongo`)                                                                                                                                                         |
| Frontend                                            | Flask + Jinja2 templates, vanilla JS, `static/css/style.css` | React (Vite) + Tailwind CSS + shadcn-style components                                                                                                                       |
| Routes                                              | Return rendered HTML (`render_template`)                     | Return JSON (`jsonify`) — required so the React SPA can consume them                                                                                                        |
| Auth                                                | Flask `session` cookie                                       | Same — Flask `session` cookie, now shared cross-origin via CORS + `withCredentials`                                                                                         |
| AI / LLM                                            | Groq API, `groq/compound`                                    | Unchanged                                                                                                                                                                   |
| PDF export (chat history, study plan, quiz results) | jsPDF in vanilla JS                                          | Same jsPDF logic, ported into React components                                                                                                                              |
| Markdown rendering                                  | `python-markdown` (Jinja filter)                             | Chat/quiz/plan answers rendered client-side with `react-markdown`; the backend still generates `response_html` via `python-markdown` for parity with the original responses |

All prompts sent to the Groq API, the study-plan schedule-building logic, the quiz JSON format,
and the performance-stats calculations are byte-for-byte the same as the original `app.py` —
only the persistence layer (SQLite → MongoDB) and the transport format (HTML → JSON) changed.
