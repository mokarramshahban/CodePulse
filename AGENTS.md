# CodePulse — Agent Instructions

## Hard Rules
1. **Git Workflow Rule:**
   - **Pull & Branch First:** Before starting any new Level or feature, run `git pull` on the main branch, then create a feature branch (`feat/<feature-name>`).
   - **Same Branch for Fixes:** If fixing or iterating on the last edit/feature, stay on the **same** feature branch—never switch branches mid-fix.
   - **Verify Before Staging:** Never run `git add` or `git commit` until all tests, builds, and verification checks pass.
   - **Ask Before Add/Commit/Push:** Once verified and clean, show `git status` and a short summary of changes, then **STOP and ask for explicit user approval** before running `git add`, `git commit`, or `git push`.
2. **Phase-Gated Execution:** Execute strictly one Level at a time. Run verification checks, update `docs/progress.md` and `docs/memory.md`, and **STOP** for user approval before starting the next Level.
3. **Context Hygiene:** Keep `AGENTS.md`, `docs/memory.md`, and `docs/progress.md` concise (under 3 KB each). Put detailed notes in separate files under `docs/`.
4. **Obsidian-Friendly Docs:** All files in `docs/` must use valid Markdown with YAML frontmatter (`title`, `tags`, `updated`) and optional `[[wikilinks]]`.
6. **README Maintenance Rule:** At the end of every Level (after verification passes), create or update the root `README.md` to showcase newly completed features, tech stack highlights, current level status, and accurate local run instructions.
7. **Mandatory Skills Rule:**
   - **`ui-ux-pro-max`:** Always invoke before designing, modifying, or polishing any UI/UX component in `web/`.
   - **`no-ai-slop`:** Always run a `/no-ai-slop` pass on `README.md`, `docs/*.md`, and user-facing UI copy before marking any Level complete.

## Tech Stack & Conventions
- `infra/` — Docker Compose, PostgreSQL 16 + `pgvector/pgvector:pg16`, SQL migrations.
- `api-py/` — Python 3.12+, FastAPI, `psycopg3` async pool, Pydantic v2, `pytest`.
- `indexer-rs/` — Rust, `tokio`, `tree-sitter` (Rust, Python, TypeScript), `ignore`, `reqwest`, `sha2`.
- `web/` — Next.js (App Router), TypeScript, React, Tailwind CSS.

## References
- `docs/harness.md` — Workflow loop and verification gates.
- `docs/architecture.md` — System design, data contracts, and API schemas.
- `docs/memory.md` — Current project state, decisions, and pitfalls.
- `docs/progress.md` — Level-by-level checklist.
