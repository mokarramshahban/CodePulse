import asyncio
from contextlib import asynccontextmanager
import json
import re
import shutil
import sys
import tempfile
import time

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from .config import get_settings
from .db import close_pool, get_conn, init_pool
from .embeddings import MockEmbeddingProvider, get_embedding_provider
from .llm import get_llm_provider
from .models import (
    IndexGithubRequest,
    IndexGithubResponse,
    IngestRequest,
    IngestResponse,
    QueryRequest,
    RepoOut,
    SourceChunk,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_pool()
    try:
        yield
    finally:
        await close_pool()


app = FastAPI(title="CodePulse API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    async with get_conn() as conn:
        async with conn.cursor() as cur:
            await cur.execute("SELECT 1")
            await cur.fetchone()
    return {
        "status": "ok",
        "db": "connected",
        "llm_provider": get_settings().llm_provider,
    }


@app.get("/repos", response_model=list[RepoOut])
async def list_repos():
    sql = """
        SELECT
            r.id,
            r.name,
            r.source_url,
            r.last_indexed_commit,
            COUNT(DISTINCT f.id) AS file_count,
            COUNT(c.id) AS chunk_count
        FROM repositories r
        LEFT JOIN files f ON f.repo_id = r.id
        LEFT JOIN code_chunks c ON c.file_id = f.id
        GROUP BY r.id
        ORDER BY r.updated_at DESC, r.id DESC
    """
    async with get_conn() as conn:
        async with conn.cursor() as cur:
            await cur.execute(sql)
            rows = await cur.fetchall()
    return [
        RepoOut(
            id=row[0],
            name=row[1],
            source_url=row[2],
            last_indexed_commit=row[3],
            file_count=row[4],
            chunk_count=row[5],
        )
        for row in rows
    ]


@app.delete("/repos/{repo_id}")
async def delete_repo(repo_id: int):
    async with get_conn() as conn:
        async with conn.transaction():
            async with conn.cursor() as cur:
                await cur.execute(
                    "DELETE FROM repositories WHERE id = %s RETURNING id",
                    (repo_id,),
                )
                row = await cur.fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Repository not found")
    return {"deleted": True, "repo_id": repo_id}


@app.post("/settings/test")
async def test_settings(
    x_llm_provider: str | None = Header(default=None),
    x_llm_api_key: str | None = Header(default=None),
    x_llm_model: str | None = Header(default=None),
    x_llm_base_url: str | None = Header(default=None),
):
    provider = (x_llm_provider or get_settings().llm_provider).lower()
    if provider == "mock":
        return {"ok": True, "provider": "mock", "message": "Mock provider ready."}

    if provider == "openai_compatible" and not x_llm_base_url:
        return {
            "ok": False,
            "provider": provider,
            "message": "Base URL is required for OpenAI-compatible endpoints.",
        }

    if provider in ("gemini", "openai", "anthropic") and not x_llm_api_key:
        return {
            "ok": False,
            "provider": provider,
            "message": f"API key is required for {provider}.",
        }

    try:
        llm = get_llm_provider(
            provider_override=provider,
            api_key_override=x_llm_api_key,
            model_override=x_llm_model,
            base_url_override=x_llm_base_url,
        )
        # Lightweight 1-chunk check
        async for _tok in llm.stream_answer("ping", []):
            break
        model_info = f" (model: {x_llm_model})" if x_llm_model else ""
        return {
            "ok": True,
            "provider": provider,
            "message": f"Connected to {provider}{model_info}.",
        }
    except Exception as exc:
        msg = str(exc)
        if x_llm_api_key and x_llm_api_key in msg:
            msg = msg.replace(x_llm_api_key, "***")
        return {
            "ok": False,
            "provider": provider,
            "message": f"Connection failed: {msg[:180]}",
        }


@app.post("/ingest", response_model=IngestResponse)
async def ingest(
    payload: IngestRequest,
    x_llm_provider: str | None = Header(default=None),
    x_llm_api_key: str | None = Header(default=None),
):
    embedder = get_embedding_provider(
        provider_override=x_llm_provider,
        api_key_override=x_llm_api_key,
    )
    chunks_inserted = 0
    chunks_skipped = 0

    async with get_conn() as conn:
        async with conn.transaction():
            async with conn.cursor() as cur:
                repo_id = None
                if payload.source_url:
                    await cur.execute(
                        "SELECT id FROM repositories WHERE source_url = %s LIMIT 1",
                        (payload.source_url,),
                    )
                    existing = await cur.fetchone()
                    if existing is not None:
                        repo_id = existing[0]
                        await cur.execute(
                            """
                            UPDATE repositories
                            SET name = %s,
                                last_indexed_commit = COALESCE(%s, last_indexed_commit),
                                updated_at = NOW()
                            WHERE id = %s
                            """,
                            (payload.repo_name, payload.commit_sha, repo_id),
                        )

                if repo_id is None:
                    await cur.execute(
                        """
                        INSERT INTO repositories (name, root_path, source_url, last_indexed_commit, updated_at)
                        VALUES (%s, %s, %s, %s, NOW())
                        ON CONFLICT (name) DO UPDATE SET
                            source_url = COALESCE(EXCLUDED.source_url, repositories.source_url),
                            last_indexed_commit = COALESCE(EXCLUDED.last_indexed_commit, repositories.last_indexed_commit),
                            updated_at = NOW()
                        RETURNING id
                        """,
                        (
                            payload.repo_name,
                            payload.source_url or payload.repo_name,
                            payload.source_url,
                            payload.commit_sha,
                        ),
                    )
                    repo_id = (await cur.fetchone())[0]

                # Collect existing content_hashes for this repo to skip re-embedding
                await cur.execute(
                    """
                    SELECT DISTINCT c.content_hash, c.embedding
                    FROM code_chunks c
                    JOIN files f ON f.id = c.file_id
                    WHERE f.repo_id = %s
                    """,
                    (repo_id,),
                )
                existing_embeddings: dict[str, list[float]] = {
                    row[0]: row[1] for row in await cur.fetchall()
                }

                # Determine which new chunks need embedding
                pending_texts: list[str] = []
                pending_hashes: list[str] = []
                seen_new: set[str] = set()
                for f in payload.files:
                    for ch in f.chunks:
                        if (
                            ch.content_hash not in existing_embeddings
                            and ch.content_hash not in seen_new
                        ):
                            seen_new.add(ch.content_hash)
                            pending_hashes.append(ch.content_hash)
                            pending_texts.append(
                                f"{f.path} {ch.symbol_name}\n{ch.content}"
                            )

                if pending_texts:
                    vectors = await embedder.embed_batch(pending_texts)
                    for h, vec in zip(pending_hashes, vectors):
                        existing_embeddings[h] = vec

                for f in payload.files:
                    await cur.execute(
                        """
                        INSERT INTO files (repo_id, file_path, language, content, content_hash, updated_at)
                        VALUES (%s, %s, %s, %s, %s, NOW())
                        ON CONFLICT (repo_id, file_path) DO UPDATE SET
                            language = EXCLUDED.language,
                            content = EXCLUDED.content,
                            content_hash = EXCLUDED.content_hash,
                            updated_at = NOW()
                        RETURNING id
                        """,
                        (repo_id, f.path, f.language, f.content, f.file_hash),
                    )
                    file_id = (await cur.fetchone())[0]

                    for ch in f.chunks:
                        vec = existing_embeddings[ch.content_hash]
                        await cur.execute(
                            """
                            INSERT INTO code_chunks (
                                file_id, file_path, symbol_name, chunk_type,
                                start_line, end_line, content, content_hash, embedding
                            )
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                            ON CONFLICT (file_id, content_hash, start_line) DO NOTHING
                            RETURNING id
                            """,
                            (
                                file_id,
                                f.path,
                                ch.symbol_name,
                                ch.chunk_type,
                                ch.start_line,
                                ch.end_line,
                                ch.content,
                                ch.content_hash,
                                vec,
                            ),
                        )
                        if await cur.fetchone() is not None:
                            chunks_inserted += 1
                        else:
                            chunks_skipped += 1

    return IngestResponse(
        repo_id=repo_id,
        files_processed=len(payload.files),
        chunks_inserted=chunks_inserted,
        chunks_skipped=chunks_skipped,
    )


@app.post("/repos/index-github", response_model=IndexGithubResponse)
async def index_github_repo(payload: IndexGithubRequest):
    url = payload.repo_url.strip().rstrip("/")
    match = re.match(
        r"^https://github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?$",
        url,
    )
    if not match:
        raise HTTPException(
            status_code=400,
            detail="Invalid GitHub URL. Expected https://github.com/owner/repo",
        )
    owner, repo = match.group(1), match.group(2)
    repo_name = (payload.repo_name or f"{owner}/{repo}").strip()

    indexer_bin = shutil.which("indexer-rs") or "/usr/local/bin/indexer-rs"
    t0 = time.perf_counter()
    tmp_dir = tempfile.mkdtemp(prefix="codepulse_gh_")
    try:
        clone_proc = await asyncio.create_subprocess_exec(
            "git",
            "clone",
            "--depth",
            "1",
            url,
            tmp_dir,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        _, clone_err = await clone_proc.communicate()
        if clone_proc.returncode != 0:
            raise HTTPException(
                status_code=400,
                detail=f"git clone failed: {clone_err.decode(errors='ignore')[:200]}",
            )

        idx_proc = await asyncio.create_subprocess_exec(
            indexer_bin,
            "--path",
            tmp_dir,
            "--repo-name",
            repo_name,
            "--source-url",
            url,
            "--api-url",
            "http://127.0.0.1:8000",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        _idx_out, idx_err = await idx_proc.communicate()
        if idx_proc.returncode != 0:
            raise HTTPException(
                status_code=500,
                detail=f"indexer-rs failed: {idx_err.decode(errors='ignore')[:200]}",
            )
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    async with get_conn() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                """
                SELECT r.id, COUNT(DISTINCT f.id), COUNT(c.id)
                FROM repositories r
                LEFT JOIN files f ON f.repo_id = r.id
                LEFT JOIN code_chunks c ON c.file_id = f.id
                WHERE r.name = %s
                GROUP BY r.id
                """,
                (repo_name,),
            )
            row = await cur.fetchone()
    if row is None:
        raise HTTPException(status_code=500, detail="Repository not found after indexing")

    return IndexGithubResponse(
        repo_id=row[0],
        repo_name=repo_name,
        files_processed=row[1],
        chunks_inserted=row[2],
        elapsed_ms=elapsed_ms,
    )


@app.post("/query")
async def query_codebase(
    payload: QueryRequest,
    x_llm_provider: str | None = Header(default=None),
    x_llm_api_key: str | None = Header(default=None),
    x_llm_model: str | None = Header(default=None),
    x_llm_base_url: str | None = Header(default=None),
):
    t0 = time.perf_counter()
    embedder = get_embedding_provider(
        provider_override=x_llm_provider,
        api_key_override=x_llm_api_key,
    )
    llm = get_llm_provider(
        provider_override=x_llm_provider,
        api_key_override=x_llm_api_key,
        model_override=x_llm_model,
        base_url_override=x_llm_base_url,
    )

    is_mock = isinstance(embedder, MockEmbeddingProvider)
    vec_weight = 0.2 if is_mock else 1.0
    fts_weight = 1.5 if is_mock else 1.0
    query_vec = (await embedder.embed_batch([payload.query]))[0]

    rrf_sql = """
        WITH vec_search AS (
            SELECT
                c.id,
                ROW_NUMBER() OVER (ORDER BY c.embedding <=> %s::vector ASC) AS rank_vec
            FROM code_chunks c
            JOIN files f ON f.id = c.file_id
            WHERE f.repo_id = %s
            ORDER BY c.embedding <=> %s::vector ASC
            LIMIT 20
        ),
        fts_search AS (
            SELECT
                c.id,
                ROW_NUMBER() OVER (
                    ORDER BY ts_rank(c.fts, plainto_tsquery('english', %s)) DESC
                ) AS rank_fts
            FROM code_chunks c
            JOIN files f ON f.id = c.file_id
            WHERE f.repo_id = %s
              AND c.fts @@ plainto_tsquery('english', %s)
            ORDER BY ts_rank(c.fts, plainto_tsquery('english', %s)) DESC
            LIMIT 20
        ),
        combined AS (
            SELECT
                COALESCE(v.id, f.id) AS id,
                COALESCE(%s / (60.0 + v.rank_vec), 0.0)
                    + COALESCE(%s / (60.0 + f.rank_fts), 0.0) AS rrf_score
            FROM vec_search v
            FULL OUTER JOIN fts_search f ON v.id = f.id
        )
        SELECT
            c.file_path,
            c.symbol_name,
            c.chunk_type,
            c.start_line,
            c.end_line,
            cb.rrf_score,
            c.content
        FROM combined cb
        JOIN code_chunks c ON c.id = cb.id
        ORDER BY cb.rrf_score DESC
        LIMIT %s
    """

    async with get_conn() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                rrf_sql,
                (
                    query_vec,
                    payload.repo_id,
                    query_vec,
                    payload.query,
                    payload.repo_id,
                    payload.query,
                    payload.query,
                    vec_weight,
                    fts_weight,
                    payload.top_k,
                ),
            )
            rows = await cur.fetchall()

    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    sources = [
        SourceChunk(
            file_path=r[0],
            symbol_name=r[1],
            chunk_type=r[2],
            start_line=r[3],
            end_line=r[4],
            rrf_score=round(float(r[5]), 6),
            latency_ms=latency_ms,
            content=r[6],
        )
        for r in rows
    ]

    async def event_stream():
        sources_payload = json.dumps([s.model_dump() for s in sources])
        yield f"event: sources\ndata: {sources_payload}\n\n"
        async for token in llm.stream_answer(payload.query, sources):
            yield f"event: token\ndata: {json.dumps({'token': token})}\n\n"
        yield "event: done\ndata: {}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@app.get("/repos/{repo_id}/file")
async def get_repo_file(repo_id: int, path: str = Query(...)):
    async with get_conn() as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                """
                SELECT file_path, language, content, content_hash, updated_at
                FROM files
                WHERE repo_id = %s AND file_path = %s
                """,
                (repo_id, path),
            )
            row = await cur.fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="File not found")
    return {
        "repo_id": repo_id,
        "file_path": row[0],
        "language": row[1],
        "content": row[2],
        "content_hash": row[3],
        "updated_at": row[4].isoformat(),
    }
