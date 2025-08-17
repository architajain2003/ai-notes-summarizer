import express from 'express';
import cors from 'cors';
import multer from 'multer';
import dotenv from 'dotenv';
import fetch from 'node-fetch';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import fs from 'fs';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } }); // 8MB

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Simple rate limiter: 30 requests per 5 minutes per IP
const rateLimiter = new RateLimiterMemory({ points: 30, duration: 300 });
app.use(async (req, res, next) => {
  try {
    await rateLimiter.consume(req.ip);
    next();
  } catch (e) {
    res.status(429).json({ error: 'Too many requests. Please slow down.' });
  }
});

// Serve minimal frontend
app.use(express.static(path.join(__dirname, 'public')));

const AI_PROVIDER = process.env.AI_PROVIDER || 'groq';
const PROVIDERS = {
  groq: {
    baseURL: 'https://api.groq.com/openai/v1',
    key: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || 'llama-3.1-70b-versatile'
  },
  openai: {
    baseURL: 'https://api.openai.com/v1',
    key: process.env.OPENAI_API_KEY,
    // Chat Completions legacy endpoint also supported for compatibility
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini'
  }
};

function buildSystemPrompt(userPrompt) {
  return `You are an assistant that transforms raw meeting/call transcripts into structured, concise, and accurate notes.
Output strictly in Markdown unless requested otherwise.

General rules:
- Respect the user's custom instruction.
- Keep facts faithful to the transcript; avoid inventing details.
- Prefer bullet points and short sentences.
- Capture agenda, key decisions, action items (with owners & due dates if present), blockers, risks, and next steps.
- Include a 2–3 sentence executive summary at the top.
- If action items are present, put them in a distinct section.

User instruction: ${userPrompt || 'Summarize clearly with bullet points and highlight action items.'}`;
}

async function callLLM({ transcript, userPrompt }) {
  const prov = PROVIDERS[AI_PROVIDER] || PROVIDERS.groq;
  const url = prov.baseURL.replace(/\/$/, '') + '/chat/completions';
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${prov.key}`
  };
  if (!prov.key) {
    throw new Error(`Missing API key for provider: ${AI_PROVIDER}`);
  }

  const system = buildSystemPrompt(userPrompt);
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: `TRANSCRIPT:\n\n${transcript}` }
  ];

  const body = {
    model: prov.model,
    messages,
    temperature: 0.2
  };

  const resp = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`LLM error ${resp.status}: ${text}`);
  }

  const data = await resp.json();
  // OpenAI-compatible response shape
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error('Empty response from LLM');
  return content;
}

app.post('/api/summarize', upload.single('file'), async (req, res) => {
  try {
    const { prompt, text } = req.body || {};
    let transcript = text || '';
    if (req.file && req.file.buffer) {
      // Accept only text-like files
      const allowed = ['text/plain', 'text/markdown', 'application/octet-stream'];
      if (!allowed.includes(req.file.mimetype)) {
        return res.status(400).json({ error: 'Only .txt or .md files are supported.' });
      }
      transcript = req.file.buffer.toString('utf8');
    }
    transcript = (transcript || '').trim();
    if (!transcript) return res.status(400).json({ error: 'Provide transcript text or upload a file.' });

    const summary = await callLLM({ transcript, userPrompt: prompt });
    res.json({ summary });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Summarization failed' });
  }
});

// Email sending
function buildTransport() {
  const secure = String(process.env.SMTP_SECURE || 'true').toLowerCase() === 'true';
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || (secure ? 465 : 587)),
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

app.post('/api/share', async (req, res) => {
  try {
    const { recipients, subject, summary } = req.body || {};
    if (!recipients || !summary) return res.status(400).json({ error: 'recipients and summary are required' });

    const emails = recipients
      .split(/[;,\s]+/)
      .map(e => e.trim())
      .filter(Boolean);

    if (emails.length === 0) return res.status(400).json({ error: 'No valid recipient addresses found' });

    const transporter = buildTransport();
    const from = process.env.EMAIL_FROM || process.env.SMTP_USER;

    const info = await transporter.sendMail({
      from,
      to: emails.join(', '),
      subject: subject || 'Meeting Summary',
      text: summary,
      html: `<pre style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace; white-space: pre-wrap;">${summary.replace(/[&<>]/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[s]))}</pre>`
    });

    res.json({ ok: true, messageId: info.messageId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Email send failed' });
  }
});

// Health check
app.get('/api/health', (req, res) => res.json({ ok: true, provider: AI_PROVIDER }));

const PORT = Number(process.env.PORT || 8080);
app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
