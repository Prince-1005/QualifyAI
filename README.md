# QualifyAI

**Autonomous Company Research & Qualification Terminal** for B2B sales teams. Research a single company or upload a CSV batch (up to 5 companies), watch a live streamed LangGraph pipeline in real time, and review a strictly cited qualification dossier.

---

## Key Features

- **Single & Batch CSV Research (Max 5):** Run one company lookup with live Server-Sent Events (SSE) progress streaming (`POST /api/research/stream`) or upload a deduplicated UTF-8 CSV batch (`POST /api/research/batch`).
- **B2B / B2C / Both Classification with Evidence:** Outputs an explicit verdict (e.g., *"`Company` is a B2C company."*), a clear rationale, and supporting evidence items citing pricing models, product pages, or customer segments.
- **Company Profile, News, Competitors & Decision-Makers:** Extracts summary, company size, locations, recent news (Google News RSS), 2–3 key competitors, and publicly listed decision-makers from primary sources.
- **Tailored Meeting Prep:** Generates 3 discovery questions and 2 likely objections with suggested grounded responses.
- **5-Layer Citation & Hallucination Guardrails:**
  - Input sanitization & prompt-injection checks
  - SSRF public-IP validation before scraping
  - Deterministic Python URL provenance audit (`Verified` / `Inferred` / `Not found`)
  - Bounded daily per-user quota & 48-hour global company caching
  - JWT authentication (`HttpOnly` cookies + Argon2 password hashing)
- **Export & History:** User-scoped MongoDB history with **PDF** (`reportlab`), **CSV**, and **JSON** exports.
- **Telegram Bot Integration:** Link a Telegram chat via a short-lived 6-digit `/link <code>` command, run `/research <company>` or upload a CSV in chat, and receive formatted summaries + PDFs synced to web history.
- **Editorial Brutalist UI:** Next.js App Router frontend with warm paper/ink styling, a unified `EventLedger` component across pipeline steps/news/history, hard-edge controls, reduced-motion support, and accessible landmarks.

---

## Architecture & Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend** | Python 3.11+, FastAPI, Uvicorn |
| **Agent Orchestration** | LangGraph (`search → scrape → extract → verify`) |
| **LLM Abstraction** | LangChain (`langchain-google-genai` Gemini Flash primary + `langchain-groq` fallback) |
| **Search & Scraping** | Tavily API (DuckDuckGo fallback), Google News RSS, `httpx` + `trafilatura` |
| **Observability** | Langfuse (`CallbackHandler`) |
| **Database** | MongoDB Atlas M0 (`motor` async driver: `users`, `company_cache` 48h TTL, `research_history`, `bot_link_codes`) |
| **Authentication** | PyJWT (access + refresh `HttpOnly` cookies), Argon2 (`pwdlib`) |
| **Exports** | ReportLab (PDF), CSV, JSON |
| **Frontend** | Next.js 15 (App Router, TypeScript), Tailwind CSS v4, Motion for React, `lucide-react` |
| **Bot Channel** | Telegram Bot API (webhook) |

---

## Project Structure

```text
QualifyAI/
├── backend/
│   ├── app/
│   │   ├── agent/          # LangGraph pipeline & search/scrape tools
│   │   ├── api/            # FastAPI routes (auth, research, history, telegram)
│   │   ├── core/           # Config & JWT/Argon2 security
│   │   ├── db/             # MongoDB client, TTL indexes & Pydantic schemas
│   │   ├── guardrails/     # Prompt-injection, SSRF, CSV & citation audit
│   │   ├── services/       # Cache-first research service & PDF/CSV exports
│   │   └── main.py         # FastAPI entry point
│   ├── tests/              # pytest unit & guardrail tests
│   ├── .env.example        # Environment variable template (no real secrets)
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── app/            # /, /history, /integrations, /login, /register
    │   ├── components/     # BriefCard, ResearchProgress, ui/ primitives
    │   └── lib/            # Typed API client & interfaces
    ├── .env.local.example
    └── package.json
```

---

## Local Setup

### 1. Backend Setup

```bash
cd backend
cp .env.example .env
# Fill in MONGODB_URI, JWT secrets, GOOGLE_API_KEY, GROQ_API_KEY, TAVILY_API_KEY, LANGFUSE_*, and optional TELEGRAM_*
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

- Health check: `http://127.0.0.1:8000/health`
- Interactive API docs: `http://127.0.0.1:8000/docs`

### 2. Frontend Setup

```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```

- Open `http://localhost:3000`

### 3. Telegram Bot Setup (Optional)

1. Create a bot with **`@BotFather`** (`/newbot`) and copy the token into `TELEGRAM_BOT_TOKEN` in `backend/.env`.
2. Set `TELEGRAM_WEBHOOK_SECRET` in `backend/.env`.
3. Expose port `8000` via HTTPS (e.g., `cloudflared tunnel --url http://localhost:8000` or your deployed backend URL) and register the webhook:

```bash
curl -X POST "https://api.telegram.org/bot<YOUR_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://<YOUR-PUBLIC-HTTPS-URL>/api/telegram/webhook", "secret_token": "<YOUR_TELEGRAM_WEBHOOK_SECRET>"}'
```

4. Sign in to the web app, open **`/integrations`**, generate a 6-digit code, and send `/link <code>` to your bot.

---

## Testing & Verification

```bash
# Backend unit & guardrail tests
cd backend
pytest -v

# Frontend production build & lint
cd frontend
npm run build
npm run lint
```

---

## License

Licensed under the [Apache License 2.0](LICENSE).
