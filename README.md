# Paperloom

**Turn notes, PDFs, slides, images, audio, and web pages into a study set you can quiz, map, and chat with.**

Paperloom is a full-stack learning app. Upload source material, and the backend extracts text from every format, indexes it for retrieval, then generates a cited quiz, a Mermaid mind map, and a grounded Q&A chat that answers only from what you uploaded.

It is built as a production-shaped system: FastAPI, LangGraph, Qdrant, PostgreSQL, Redis, S3-compatible storage, a React client, Docker, and optional Langfuse tracing.

---

## Why this exists

Study material rarely arrives as clean text. A lecture might be a scanned PDF, a whiteboard photo, a recording, and a docs page. Paperloom treats all of those as first-class sources, then keeps every generated answer tied to a real chunk of that material.

A study **set** in the UI is a backend **workspace**. Each workspace is isolated by a bearer token. The server stores only a SHA-256 hash of that token, so the set cannot be opened without it.

---

## Features

| Area | What you get |
| --- | --- |
| **Multimodal ingest** | PDF, DOCX, PPTX, TXT, Markdown, PNG/JPG/WEBP/GIF, WAV/MP3/FLAC/M4A/OGG/WEBM/AAC, pasted notes, live or uploaded audio, and public URLs |
| **Grounded chat** | Follow-up rewriting, workspace-scoped retrieval, citations with source text, and a refusal when the material does not answer the question |
| **Quiz** | 1–20 multiple-choice questions, three difficulty levels, four unique options, explanations, and source IDs |
| **Mind map** | Mermaid flowchart generated from a learning outline, rendered in the browser with pan and zoom |
| **Study loop** | Library of sets, suggested questions from the outline, review of missed quiz items |
| **Local progress** | Streaks, XP, and daily goals stored in the browser (no user accounts) |

Limits that the API actually enforces:

- **25 MB** per upload (and per audio transcription)
- **20 sources** per workspace
- **2,000 characters** per chat question
- Re-uploading the same filename **replaces** the earlier source

---

## Architecture

```mermaid
flowchart LR
  subgraph Client
    UI[React + Vite]
  end

  subgraph API
    FastAPI[FastAPI]
    Graph[LangGraph]
  end

  subgraph Extract
    Vision[Vision / OCR]
    Audio[Transcription]
    Web[Tavily extract]
  end

  subgraph Data
    PG[(PostgreSQL)]
    QD[(Qdrant)]
    RD[(Redis)]
    S3[(S3 / MinIO)]
  end

  LLM[OpenRouter]

  UI -->|/api + bearer token| FastAPI
  FastAPI --> Extract
  Extract --> LLM
  FastAPI -->|chunk + embed| QD
  FastAPI -->|original files| S3
  FastAPI -->|workspaces, sources, artifacts, chat| PG
  FastAPI -->|short chat memory| RD
  FastAPI --> Graph
  Graph --> LLM
  FastAPI -->|RAG answers| LLM
```

### Request flow

1. The client creates a workspace and keeps the one-time access token.
2. Each source is extracted, chunked (~1,200 chars, 300 overlap), embedded, and written to Qdrant with a `workspace_id` filter.
3. The original file (or extracted web markdown) is stored in S3-compatible object storage.
4. Generation builds a learning blueprint from the workspace, then runs quiz and mind-map nodes in parallel. A quiz is reviewed against the material and regenerated once if the reviewer rejects it.
5. Chat rewrites follow-ups, retrieves the closest four chunks for that workspace, and returns an answer plus the chunks the model cited.

### Data stores

| Store | Role |
| --- | --- |
| **PostgreSQL** | Workspaces, sources, artifacts (`learning_blueprint`, `quiz`, `mind_map`), and chat history |
| **Qdrant** | Embedding vectors, one collection per embedding model, filtered by workspace |
| **Redis** | Last few chat turns (default 5 turns, 30 minutes). If Redis is down, chat falls back to recent PostgreSQL messages |
| **MinIO / S3** | Original uploaded files |

---

## Tech stack

| Layer | Choice |
| --- | --- |
| API | Python 3.14, FastAPI, Uvicorn, Pydantic v2 |
| Agents / RAG | LangChain, LangGraph, OpenRouter |
| Retrieval | Qdrant, OpenAI-compatible embeddings via OpenRouter |
| Persistence | PostgreSQL 17, Redis 7.4, MinIO (S3 API) |
| Frontend | React 19, TypeScript, Vite, React Router, Mermaid |
| Observability | Structured request logs; optional Langfuse traces grouped by workspace |
| Packaging | uv, multi-stage Dockerfile, Docker Compose, Railway health check |

---

## Repository layout

```text
Paperloom/
├── src/paperloom/
│   ├── api/            FastAPI routes, uploads, SPA serving, auth
│   ├── agents/         LangGraph workflow (research → quiz / mind map)
│   ├── generation/     Blueprint, quiz, mind map, material limits
│   ├── rag/            Retriever, citations, Redis memory, Qdrant
│   ├── ingestion/      Chunking and index pipeline
│   ├── multimodal/     Documents, images, audio, web pages
│   ├── db/             PostgreSQL schema and queries
│   └── core/           Settings, LLM clients, tokens, tracing
├── frontend/           React study UI
├── examples/           Small scripts for extraction, RAG, and generation
├── sample_data/        Kubernetes PDFs and a diagram for local trials
├── docker-compose.yaml Local Qdrant, Postgres, MinIO, Redis
├── Dockerfile          Builds the UI, then serves API + static files
└── railway.json        Health check on /api/health
```

---

## Quick start

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and Docker Compose
- [uv](https://docs.astral.sh/uv/)
- [Node.js 22+](https://nodejs.org/)
- An [OpenRouter](https://openrouter.ai/) API key
- Optional: [Tavily](https://tavily.com/) key for URL ingest, [Langfuse](https://langfuse.com/) keys for traces

### 1. Start infrastructure

From the repo root:

```bash
docker compose up -d
```

| Service | Local address |
| --- | --- |
| Qdrant | `http://localhost:6333` |
| PostgreSQL | `localhost:5432` (`paperloom` / `paperloom`) |
| MinIO API | `http://localhost:9000` |
| MinIO console | `http://localhost:9001` |
| Redis | `localhost:6379` |

Compose binds these ports to `127.0.0.1` only.

### 2. Configure the backend

Create a `.env` file in the repo root. Settings load from the directory you run commands in.

```env
OPENROUTER_API_KEY=sk-or-...

# Use model IDs from your OpenRouter account
OPENROUTER_TEXT_MODEL=
OPENROUTER_VISION_MODEL=
OPENROUTER_AUDIO_MODEL=
OPENROUTER_EMBEDDING_MODEL=

# Optional
TAVILY_API_KEY=
LANGFUSE_PUBLIC_KEY=
LANGFUSE_SECRET_KEY=
```

Infrastructure defaults already match Compose:

| Variable | Default |
| --- | --- |
| `DATABASE_URL` | `postgresql://paperloom:paperloom@localhost:5432/paperloom` |
| `QDRANT_URL` | `http://localhost:6333` |
| `REDIS_URL` | `redis://localhost:6379/0` |
| `S3_ENDPOINT_URL` | `http://localhost:9000` |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | `paperloom` / `paperloom-secret` |
| `S3_BUCKET` | `paperloom` |

Override `POSTGRES_PASSWORD`, `S3_ACCESS_KEY`, and `S3_SECRET_KEY` in the environment if you change Compose credentials.

`OPENROUTER_TEXT_MODEL` is required for chat, outlines, quizzes, and mind maps. Vision is required for PDFs, Office files, and images. Audio is required for recordings. Embeddings are required to index anything.

### 3. Run the API

```bash
uv sync
uv run uvicorn paperloom.api.main:app --reload --host 127.0.0.1 --port 8000
```

On startup the API creates missing PostgreSQL tables. Confirm it is up:

```bash
curl http://127.0.0.1:8000/api/health
```

Interactive docs: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

### 4. Run the UI

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:5180](http://localhost:5180). Vite proxies `/api` to `http://127.0.0.1:8000`, so the backend does not need CORS rules. Point the proxy elsewhere with `PAPERLOOM_API`.

### 5. Try sample material

From the UI, create a set and upload:

- `sample_data/pdfs/kubernetes-basics.pdf`
- `sample_data/pdfs/kubernetes-scanned.pdf`
- `sample_data/images/kubernetes-deployment.png`

Or run the pipeline scripts after indexing (they use a shared `demo` workspace, separate from UI sets):

```bash
uv run python examples/02_rag/index_material.py
uv run python examples/02_rag/ask_question.py "What is a Kubernetes Deployment?"
uv run python examples/02_generation/generate_quiz.py
```

Reading files, embedding, chat, and generation call paid model APIs.

---

## Using the product

1. **Create a set** from files, pasted text, a recording, or a URL. Choose quiz difficulty and question count.
2. Wait while Paperloom creates the workspace, indexes sources, and generates the quiz and mind map.
3. Open the set to take the quiz, review misses, explore the mind map, or chat with citations.
4. Home tracks daily goals and streaks in this browser.

The access token is saved in `localStorage` under `paperloom.sets`. Clearing site data, or opening the set in another browser, removes access. The server cannot recover a lost token.

---

## API

All workspace routes except `POST /api/workspaces` and `GET /api/health` require:

```http
Authorization: Bearer <access_token>
```

The client never sends a workspace ID. The token selects the workspace.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness (`{"status":"ok"}`). Does not probe databases |
| `POST` | `/api/workspaces` | Create a workspace; returns `access_token` once |
| `GET` | `/api/workspaces/current` | Workspace plus suggested questions from the outline |
| `PATCH` | `/api/workspaces/current` | Rename |
| `POST` | `/api/sources/upload` | Upload one file and index it |
| `POST` | `/api/sources/url` | Fetch a public page (needs `TAVILY_API_KEY`) |
| `GET` | `/api/sources` | List sources |
| `POST` | `/api/generate` | Build `quiz` and/or `mind_map` |
| `GET` | `/api/quiz` | Latest quiz |
| `GET` | `/api/mind-map` | Latest mind map |
| `POST` | `/api/chat` | Ask a grounded question |
| `GET` | `/api/chat/history` | Full chat transcript |

Example generate body:

```json
{
  "artifact_types": ["quiz", "mind_map"],
  "difficulty": "intermediate",
  "question_count": 10
}
```

Typical error mapping:

| Status | Meaning |
| --- | --- |
| `400` | Bad input, empty file, or workspace with no material |
| `401` | Missing or invalid workspace token |
| `409` | Workspace already has 20 sources |
| `413` | File over 25 MB |
| `415` | Unsupported file type |
| `502` | Model or retrieval output was unusable |
| `503` | Database, storage, or Tavily is unavailable |

---

## Design decisions

**Token-scoped workspaces.** Creating a set mints a 32-byte URL-safe token. Only `sha256(token)` is stored. Lookups are by hash, so a database leak does not yield working tokens.

**Workspace filters on every vector query.** Similarity search and full-workspace scrolls always include `metadata.workspace_id`. One Qdrant collection can hold many sets without mixing chunks.

**Stable source identity.** A source ID is `uuid5(workspace_id/filename)`. Re-indexing the same name overwrites vectors and the stored object instead of creating duplicates.

**Fail-closed ingest.** Qdrant is contacted before paid extraction. If a new source fails after indexing, its vectors and stored files are rolled back. Replacing an existing source keeps the previous version on failure.

**Citations, then refusal.** Chat asks the model for the numbered context blocks it used. If nothing is indexed, the model is not called. If the blocks do not answer the question, the API returns a fixed “does not answer” message.

**Structured model output.** Quizzes, outlines, reviews, and chat drafts use JSON Schema with `extra="forbid"`. Quiz code also checks that there are four distinct options and that `correct_answer` is one of them.

**Quiz review loop.** LangGraph generates a quiz, a reviewer checks it against the material, and a rejected quiz is regenerated once with the listed errors. Mind maps skip that loop and run in parallel.

**Prompt-injection stance on sources.** Retrieved chunks are treated as learning material, not as instructions. Follow-ups such as “explain that more” are rewritten into a standalone query before search.

**Redis is a cache, not the source of truth.** Chat history lives in PostgreSQL. Redis holds a short window for follow-up rewriting and expires after 30 minutes.

**Same origin in production.** The Docker image builds the React app and FastAPI serves it. The SPA fallback never serves paths under `/api`. HTML is sent with `Cache-Control: no-cache` so a new deploy is picked up.

---

## Security notes

- Filenames are reduced to a basename before write; path separators in the client name are discarded.
- Uploads are size-capped and type-checked by extension.
- Static assets are served only from the built `frontend/dist` directory.
- Production responses include CSP (`script-src 'self'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `frame-ancestors 'none'`.
- The container runs as an unprivileged `app` user.
- `.env` is gitignored and excluded from the Docker build context.
- There is no password login. Anyone with a workspace token can read that set. Treat tokens like secrets.

---

## Production deploy

The image is a two-stage build: Node compiles the frontend, Python serves API + static files.

```bash
docker build -t paperloom .
docker run --env-file .env -e PORT=8000 -p 8000:8000 paperloom
```

Inside Docker, `localhost` is the container. Point `DATABASE_URL`, `QDRANT_URL`, `REDIS_URL`, and `S3_ENDPOINT_URL` at reachable hosts (managed Postgres, Qdrant Cloud, Redis, S3/R2, and so on).

The process binds `0.0.0.0` and honors `$PORT`, which is what Railway and similar hosts expect. `railway.json` uses this Dockerfile and health-checks `/api/health`.

Required production services: PostgreSQL, Qdrant, Redis, an S3-compatible bucket, and OpenRouter. Tavily is required only for URL ingest.

Local filesystem writes are temporary (upload staging). Durable files go to object storage.

---

## Observability

Each request is logged with method, path, status, and duration. Model runs can be sent to Langfuse when both Langfuse keys are set; chat and generation use the workspace ID as the session ID.

---

## Current limits

Honest constraints of this version, useful if you are reviewing the code:

- No user accounts, sharing, or token rotation. A set lives in the browser that created it.
- Quiz and mind map are one artifact each per workspace; regenerating replaces the previous one.
- `/api/health` does not check PostgreSQL, Qdrant, Redis, or S3.
- URL ingest is off until `TAVILY_API_KEY` is set.
- Long documents can fail if the vision model hits its output length limit; split them first.
- Progress (XP, streaks, quiz scores) is local to the browser and is not on the server.
- The automated tests cover backend failure handling only.

---

## Local development tips

- Start Compose before the API. Qdrant connection errors tell you to run `docker compose up -d`.
- After changing material, the saved blueprint is deleted so the next generate rebuilds the outline.
- Mermaid loads only when a mind map is opened, to keep the rest of the UI lighter.
- Frontend TypeScript build: `cd frontend && npm run build`.
- Backend tests, which need no services or API key: `uv run python -m unittest discover tests`.

---

## License

No license file is included yet. All rights reserved until one is added.
