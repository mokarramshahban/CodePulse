from contextlib import asynccontextmanager
from psycopg_pool import AsyncConnectionPool
from pgvector.psycopg import register_vector_async

from .config import get_settings

_pool: AsyncConnectionPool | None = None


async def _configure_conn(conn):
    await register_vector_async(conn)


async def init_pool() -> AsyncConnectionPool:
    global _pool
    if _pool is None:
        settings = get_settings()
        _pool = AsyncConnectionPool(
            conninfo=settings.database_url,
            min_size=1,
            max_size=10,
            open=False,
            configure=_configure_conn,
        )
        await _pool.open()
    return _pool


async def close_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


@asynccontextmanager
async def get_conn():
    pool = await init_pool()
    async with pool.connection() as conn:
        yield conn
