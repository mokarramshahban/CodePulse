# CodePulse — Real-Time Codebase & Docs RAG Engine

CodePulse is a full-stack Retrieval-Augmented Generation (RAG) engine for codebases and documentation. It combines AST-aware code chunking in Rust, Hybrid Search (pgvector cosine similarity + PostgreSQL full-text search via Reciprocal Rank Fusion) in Python/FastAPI, and a split-pane streaming UI in Next.js.

## Architecture
- **`infra/`** — Docker Compose running `pgvector/pgvector:pg16` with HNSW (`embedding vector(1536)`) and GIN (`fts tsvector`) indexes.
- **`indexer-rs/`** — Rust (`tokio`, `tree-sitter`, `ignore`, `sha2`, `reqwest`) AST indexer for `.rs`, `.py`, `.ts`, `.tsx`, `.js`, `.jsx`, `.html`, `.css`, `.json`, and `.md` files with SHA-256 content-hash deduplication.
- **`api-py/`** — Python 3.12+ FastAPI + `psycopg3` async pool orchestrator with pluggable embedding/LLM providers (`mock` or `openai`), `POST /ingest`, `POST /query` (SSE streaming with RRF `k=60`), `GET /repos`, and `GET /repos/{id}/file`.
- **`web/`** — Next.js (App Router, TypeScript, Tailwind CSS) split-pane UI with streaming RAG chat, source RRF/latency cards, `prism-react-renderer` code viewer with line-range highlighting, and a **Settings → Manage** BYOK modal (Mock, Google Gemini, OpenAI stored in `localStorage` only).

## Current Status
- [x] **Level 0:** Harness, Rules & Obsidian Docs Bootstrap
- [x] **Level 1:** Infrastructure & PostgreSQL + pgvector Schema
- [x] **Level 2:** Python + FastAPI RAG Orchestrator (`api-py/`)
- [x] **Level 3:** Rust AST Indexer (`indexer-rs/`)
- [x] **Level 4:** Next.js + TypeScript Split-Pane UI (`web/`)
- [x] **Level 5:** Benchmarks, Polish & Final Docs

## Benchmarks
Measured on `CodePulse` (`154` files, `1,284` chunks) with `mock` embeddings:

| Metric | Result |
|---|---|
| Release Indexer (`indexer-rs --release`) | `17.81s` (`8.65 files/sec`, `72.10 chunks/sec`) |
| Hybrid RRF Query Latency (`p50` / 20 queries) | `90.32 ms` |
| Hybrid RRF Query Latency (`p95` / 20 queries) | `102.43 ms` |

## Local Setup & Run

### Option A: One-Command Full-Stack (Docker)
Start PostgreSQL (`pgvector`), FastAPI, and Next.js together:
```powershell
docker compose up --build
```
Then open `http://localhost:3000` (API at `http://localhost:8000`).

### Option B: Run Services Individually
1. **PostgreSQL + pgvector:**
```powershell
docker compose -f infra/docker-compose.yml up -d --wait
```

### 2. Start the FastAPI Orchestrator (`api-py/`)
```powershell
api-py/.venv/Scripts/python.exe -c "import asyncio, sys, uvicorn; sys.path.insert(0, 'api-py'); config = uvicorn.Config('app.main:app', host='127.0.0.1', port=8000); server = uvicorn.Server(config); asyncio.run(server.serve(), loop_factory=asyncio.SelectorEventLoop)"
```

### 3. Index a Repository (`indexer-rs/`)
```powershell
cargo run --manifest-path indexer-rs/Cargo.toml -- --path . --repo-name CodePulse
```

### 4. Start the Next.js UI (`web/`)
```powershell
cd web
npm run dev
```
Open `http://localhost:3000`.
