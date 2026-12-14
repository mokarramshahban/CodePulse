import json
import pytest
from httpx import ASGITransport, AsyncClient

from app.db import close_pool, get_conn, init_pool
from app.main import app


@pytest.fixture(autouse=True)
async def setup_and_cleanup():
    await init_pool()
    yield
    async with get_conn() as conn:
        async with conn.cursor() as cur:
            await cur.execute("DELETE FROM repositories WHERE name = 'test-codepulse-repo'")
    await close_pool()


@pytest.mark.asyncio
async def test_health():
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        resp = await client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["db"] == "connected"
    assert "llm_provider" in data


@pytest.mark.asyncio
async def test_ingest_dedup_query_and_file():
    payload = {
        "repo_name": "test-codepulse-repo",
        "source_url": "https://example.com/test-repo",
        "commit_sha": "abc1234",
        "files": [
            {
                "path": "src/auth.py",
                "language": "python",
                "file_hash": "filehash_auth_1",
                "content": "def verify_token(token: str) -> bool:\n    return token == 'secret'\n",
                "chunks": [
                    {
                        "symbol_name": "verify_token",
                        "chunk_type": "function",
                        "start_line": 1,
                        "end_line": 2,
                        "content": "def verify_token(token: str) -> bool:\n    return token == 'secret'",
                        "content_hash": "chunkhash_verify_token_1",
                    }
                ],
            }
        ],
    }

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        # 1. Initial ingest
        r1 = await client.post("/ingest", json=payload)
        assert r1.status_code == 200
        d1 = r1.json()
        assert d1["files_processed"] == 1
        assert d1["chunks_inserted"] == 1
        assert d1["chunks_skipped"] == 0
        repo_id = d1["repo_id"]

        # 2. Second ingest (deduplication)
        r2 = await client.post("/ingest", json=payload)
        assert r2.status_code == 200
        d2 = r2.json()
        assert d2["chunks_inserted"] == 0
        assert d2["chunks_skipped"] == 1

        # 3. GET /repos
        r_repos = await client.get("/repos")
        assert r_repos.status_code == 200
        repos = [r for r in r_repos.json() if r["id"] == repo_id]
        assert len(repos) == 1
        assert repos[0]["last_indexed_commit"] == "abc1234"
        assert repos[0]["file_count"] == 1
        assert repos[0]["chunk_count"] == 1

        # 4. GET /repos/{repo_id}/file
        r_file = await client.get(f"/repos/{repo_id}/file", params={"path": "src/auth.py"})
        assert r_file.status_code == 200
        assert "verify_token" in r_file.json()["content"]

        # 5. POST /query (SSE)
        async with client.stream(
            "POST", "/query", json={"repo_id": repo_id, "query": "verify_token", "top_k": 5}
        ) as resp:
            assert resp.status_code == 200
            body = (await resp.aread()).decode("utf-8")

        assert "event: sources" in body
        assert "event: token" in body
        assert "event: done" in body

        # Parse sources event
        for block in body.strip().split("\n\n"):
            if block.startswith("event: sources"):
                data_line = block.split("\n", 1)[1].removeprefix("data: ")
                sources = json.loads(data_line)
                assert len(sources) == 1
                assert sources[0]["symbol_name"] == "verify_token"
                assert sources[0]["rrf_score"] > 0
