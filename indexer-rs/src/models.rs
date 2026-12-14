use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Clone)]
pub struct ChunkIn {
    pub symbol_name: String,
    pub chunk_type: String,
    pub start_line: usize,
    pub end_line: usize,
    pub content: String,
    pub content_hash: String,
}

#[derive(Debug, Serialize, Clone)]
pub struct FileIn {
    pub path: String,
    pub language: String,
    pub file_hash: String,
    pub content: String,
    pub chunks: Vec<ChunkIn>,
}

#[derive(Debug, Serialize)]
pub struct IngestRequest {
    pub repo_name: String,
    pub source_url: Option<String>,
    pub commit_sha: Option<String>,
    pub files: Vec<FileIn>,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)]
pub struct IngestResponse {
    pub repo_id: i64,
    pub files_processed: usize,
    pub chunks_inserted: usize,
    pub chunks_skipped: usize,
}
