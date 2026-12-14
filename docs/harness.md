---
title: Harness & Workflow
tags: [codepulse, harness, workflow]
updated: 2026-12-14
---

# Harness & Workflow

## Session Start Protocol
1. Read [[memory]] (`docs/memory.md`) for current state, decisions, and known pitfalls.
2. Read [[progress]] (`docs/progress.md`) to confirm the active Level.
3. Review [[architecture]] (`docs/architecture.md`) when implementing or modifying interfaces.

## Phase-Gated Execution Loop
1. **Pull & Branch:** Run `git pull` on `main`, then create `feat/<feature-name>` (stay on the same branch for fixes).
2. **Plan & Implement:** Work strictly within the current Level's scope.
3. **Verify:** Run the Level's verification checks (build, tests, schema checks, or smoke tests) before staging.
4. **Record & README:** Update `docs/memory.md`, `docs/progress.md`, and root `README.md` (with newly completed features, tech stack, and local run instructions). Run `no-ai-slop` on docs/README/UI copy, and `ui-ux-pro-max` before any `web/` UI work.
5. **Stop & Ask:** Show `git status` and a summary, then wait for explicit user approval before `git add`, `git commit`, `git push`, or starting the next Level.

## Verification Gates
- **Level 0:** All 5 bootstrap files exist, are valid Markdown, and under 3 KB for core state files.
- **Level 1:** Docker `pgvector/pgvector:pg16` running, `001_init.sql` applied, HNSW and GIN indexes verified via `psql`.
- **Level 2:** `pytest` passes for `/ingest` deduplication and `/query` RRF ranking.
- **Level 3:** `cargo test` passes; binary indexes `CodePulse` and stores chunks + embeddings in Postgres.
- **Level 4:** `npm run build` / typecheck passes; end-to-end streaming + citation click verified in browser.
- **Level 5:** Ingestion benchmark recorded; full end-to-end smoke test passes.
