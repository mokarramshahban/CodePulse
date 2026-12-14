from pydantic import BaseModel, Field


class ChunkIn(BaseModel):
    symbol_name: str
    chunk_type: str
    start_line: int
    end_line: int
    content: str
    content_hash: str


class FileIn(BaseModel):
    path: str
    language: str
    file_hash: str
    content: str
    chunks: list[ChunkIn] = Field(default_factory=list)


class IngestRequest(BaseModel):
    repo_name: str
    source_url: str | None = None
    commit_sha: str | None = None
    files: list[FileIn] = Field(default_factory=list)


class IngestResponse(BaseModel):
    repo_id: int
    files_processed: int
    chunks_inserted: int
    chunks_skipped: int


class RepoOut(BaseModel):
    id: int
    name: str
    source_url: str | None
    last_indexed_commit: str | None
    file_count: int
    chunk_count: int


class QueryRequest(BaseModel):
    repo_id: int
    query: str
    top_k: int = Field(default=6, ge=1, le=20)


class SourceChunk(BaseModel):
    file_path: str
    symbol_name: str
    chunk_type: str
    start_line: int
    end_line: int
    rrf_score: float
    latency_ms: float
    content: str


class IndexGithubRequest(BaseModel):
    repo_url: str
    repo_name: str | None = None


class IndexGithubResponse(BaseModel):
    repo_id: int
    repo_name: str
    files_processed: int
    chunks_inserted: int
    elapsed_ms: float
