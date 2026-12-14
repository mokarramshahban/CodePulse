# CodePulse

Hybrid vector and full-text codebase Q&A with clickable, line-level citations.

## Features

- **Rust AST Indexer (`indexer-rs/`):** Walks repositories respecting `.gitignore`, extracts functions, structs, classes, and interfaces via `tree-sitter` (Rust, Python, TypeScript/TSX, JavaScript/JSX) plus line-window chunks for HTML, CSS, JSON, and Markdown, and deduplicates by SHA-256 `content_hash`.
- **Hybrid RRF Search (`api-py/`):** Combines `pgvector` HNSW cosine similarity and PostgreSQL `tsvector` full-text search via Reciprocal Rank Fusion (`k=60`), streaming answers over Server-Sent Events (SSE) with `[file_path:start_line-end_line]` citations.
- **One-Click GitHub Indexing:** Paste any public `https://github.com/owner/repo` URL in the UI to shallow-clone, parse, and index it directly into PostgreSQL without installing Rust locally.
- **Bring Your Own Key (BYOK):** Switch between **Mock (Local Demo)**, **Google Gemini**, **OpenAI**, **Anthropic (Claude)**, or any **OpenAI-Compatible** endpoint (OpenRouter, Groq, Ollama) from the Settings modal.

## Quick Start

```bash
git clone https://github.com/mokarramshahban/CodePulse.git
cd CodePulse
docker compose up --build
```

Open `http://localhost:3000` (FastAPI runs on `http://localhost:8000`, PostgreSQL + `pgvector` on port `5433`).

## Architecture

- **`indexer-rs/`** — Rust (`tokio`, `tree-sitter`, `ignore`, `sha2`, `reqwest`) AST parser and concurrent batch uploader.
- **`api-py/`** — Python 3.12+ FastAPI + `psycopg3` async pool orchestrating `/ingest`, `/query` (SSE), `/repos`, and `/settings/test`.
- **`infra/`** — PostgreSQL 16 + `pgvector` schema with HNSW (`embedding vector(1536)`) and GIN (`fts tsvector`) indexes.
- **`web/`** — Next.js (App Router, TypeScript, Tailwind CSS) split-pane UI with `prism-react-renderer` syntax highlighting and line-range auto-scroll.

## Benchmarks

Measured on `CodePulse` (`154` files, `1,284` chunks) with `mock` embeddings:

| Metric | Result |
|---|---|
| Release Indexer (`indexer-rs --release`) | `17.81s` (`8.65 files/sec`, `72.10 chunks/sec`) |
| Hybrid RRF Query Latency (`p50` / 20 queries) | `90.32 ms` |
| Hybrid RRF Query Latency (`p95` / 20 queries) | `102.43 ms` |

## Security & Privacy

API keys entered in **Settings** are stored in your browser's `localStorage` only, sent per-request via headers, and never persisted or logged on the server.
