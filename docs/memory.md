---
title: Project Memory
tags: [codepulse, memory, state]
updated: 2026-12-14
---

# Project Memory

## Current State
- **Active Level:** Level 4 (Next.js + TypeScript Split-Pane UI `web/`)
- **Status:** Complete and verified (`tsc --noEmit`, `npm run build`, and E2E API/UI check passed); awaiting approval to stage/commit/push `feat/level-4-nextjs-ui`.

## Key Decisions
- Monorepo layout: `infra/`, `api-py/`, `indexer-rs/`, `web/`, `docs/`.
- Hybrid search uses PostgreSQL `pgvector` (cosine similarity, 1536-dim) + `ts_rank` combined via Reciprocal Rank Fusion (RRF, `k=60`).
- Docker Postgres mapped to host port `5433` to avoid local Windows PostgreSQL conflicts on `5432`.
- Pluggable `EmbeddingProvider` and `LLMProvider` with deterministic `mock` mode when `LLM_PROVIDER=mock` or API keys are absent.
- Git workflow: pull `main` & branch `feat/<name>` before new Levels, stay on same branch for fixes, verify before staging, and ask approval before `add`/`commit`/`push`.

## Known Pitfalls
- On Windows, `psycopg` async pool requires `WindowsSelectorEventLoopPolicy` (configured in `api-py/app/main.py` and `api-py/tests/conftest.py`).
