# AI Meeting Notes Summarizer & Sharer

Minimal full‑stack app to upload/paste meeting transcripts, generate an AI summary using Groq (or OpenAI), edit the summary, and share it via email.

## Features
- Upload `.txt`/`.md` transcript or paste raw text
- Custom instruction for the AI (e.g., “Highlight only action items”)
- Generates structured Markdown summary (exec summary, bullets, action items)
- Edit summary in place
- Share via email to multiple recipients

## Tech Stack
- **Backend:** Node.js + Express, Multer, Nodemailer, Rate Limiter
- **AI:** Groq (OpenAI-compatible Chat Completions API) — switchable to OpenAI
- **Frontend:** Static HTML + vanilla JS (extremely basic as requested)
- **Deployment:** Single Node process; Dockerfile included; can deploy to Render/Fly/Railway/etc.

## Quick Start (Local)
1. Install Node 18+.
2. Copy `.env.example` to `.env` and fill in values (Groq/OpenAI key and SMTP settings).
3. Install deps and run:
   ```bash
   npm install
   npm run dev
   ```
4. Open http://localhost:8080/

## Environment Variables
See `.env.example` for all vars. **Important:** Use an SMTP provider or Gmail App Passwords (2FA) for email.

## Deployment (Render — free/simple)
1. Push this folder to a GitHub repo.
2. Create a new **Web Service** on Render:
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Runtime: Node 18+
3. Add the env vars from `.env.example` in Render.
4. Add a custom domain or use the Render URL.

### Docker
Build and run:
```bash
docker build -t ai-notes .
docker run -p 8080:8080 --env-file .env ai-notes
```

## API
- `POST /api/summarize` — multipart (`file`, `prompt`, optional `text`) **or** JSON (`text`, `prompt`)
  - Returns: `{ summary }`
- `POST /api/share` — JSON `{ recipients, subject?, summary }`
  - Returns: `{ ok: true, messageId }`

## Notes
- The Groq endpoint is OpenAI-compatible and set to `https://api.groq.com/openai/v1`.
- Suggested models: `llama-3.1-70b-versatile` (high quality) or `llama-3.1-8b-instant` (fast).
- Rate limit is minimal; tune in `server.js` as needed.
