# Paperloom frontend

React + TypeScript + Vite client for the Paperloom FastAPI backend.

```bash
# 1. backend (from the repo root): docker compose up -d && uv run uvicorn paperloom.api.main:app
# 2. frontend
cd frontend
npm install
npm run dev        # http://localhost:5180
```

`/api/*` is proxied to `http://127.0.0.1:8000` (override with `PAPERLOOM_API`), so the
backend needs no CORS configuration.

## How it maps to the API

- A **set** is a backend *workspace*. The bearer token returned by `POST /api/workspaces`
  is the only way back in, so the browser keeps it in `localStorage` (`paperloom.sets`).
- **Create** uploads files / pasted text (as `.txt`) / audio / a URL, then calls `POST /api/generate`.
- **Quiz**, **Mind map** and **Chat** read `/api/quiz`, `/api/mind-map`, `/api/chat`.
  The mind map is Mermaid source, rendered client-side.
- Streaks, XP, daily goals and quiz results are local to the browser (the API has no accounts).
