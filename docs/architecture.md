---
title: System Architecture
tags: [codepulse, architecture, design]
updated: 2026-12-14
---

# System Architecture

CodePulse is a real-time codebase and documentation RAG engine composed of four layers:

1. **Infrastructure (`infra/`):** PostgreSQL 16 with `pgvector` (`vector(1536)`), HNSW index on embeddings, and GIN index on generated `tsvector` (`fts`).
2. **Rust AST Indexer (`indexer-rs/`):** Walks repositories respecting `.gitignore`, parses Rust/Python/TypeScript with `tree-sitter`, computes SHA-256 `content_hash` per chunk, and streams batched payloads to `POST /ingest`.
3. **Python RAG Orchestrator (`api-py/`):** FastAPI + `psycopg3` async pool. Handles `/ingest` deduplication + batch embeddings, `/query` hybrid search (pgvector cosine + `ts_rank` via RRF) with SSE streaming (`sources` + `token` events), and `/repos/{id}/file`.
4. **Next.js Split-Pane UI (`web/`):** Repository selector + streaming RAG chat on the left; syntax-highlighted code viewer with `start_line`–`end_line` highlighting on the right.

Related: [[harness]], [[memory]], [[progress]]
