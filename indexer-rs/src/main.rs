mod chunker;
mod models;
mod walker;

use clap::Parser;
use models::{IngestRequest, IngestResponse};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::Semaphore;

#[derive(Parser, Debug)]
#[command(name = "indexer-rs", about = "CodePulse AST Indexer")]
struct Args {
    /// Local directory to index
    #[arg(long)]
    path: PathBuf,

    /// Repository name (defaults to directory name)
    #[arg(long)]
    repo_name: Option<String>,

    /// Optional source URL for repository deduplication
    #[arg(long)]
    source_url: Option<String>,

    /// FastAPI orchestrator base URL
    #[arg(long, default_value = "http://127.0.0.1:8000")]
    api_url: String,

    /// Concurrent batch requests
    #[arg(long, default_value_t = 4)]
    concurrency: usize,

    /// Files per batch
    #[arg(long, default_value_t = 10)]
    batch_size: usize,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let args = Args::parse();
    let start = Instant::now();

    let repo_name = args.repo_name.unwrap_or_else(|| {
        args.path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "codepulse-repo".to_string())
    });

    let files = walker::discover_and_chunk(&args.path);
    let total_files = files.len();
    let total_chunks: usize = files.iter().map(|f| f.chunks.len()).sum();

    let client = reqwest::Client::new();
    let sem = Arc::new(Semaphore::new(args.concurrency.max(1)));
    let ingest_url = format!("{}/ingest", args.api_url.trim_end_matches('/'));

    let mut handles = Vec::new();
    for batch in files.chunks(args.batch_size.max(1)) {
        let permit = sem.clone().acquire_owned().await?;
        let client = client.clone();
        let url = ingest_url.clone();
        let req_body = IngestRequest {
            repo_name: repo_name.clone(),
            source_url: args
                .source_url
                .clone()
                .or_else(|| Some(args.path.to_string_lossy().replace('\\', "/"))),
            commit_sha: None,
            files: batch.to_vec(),
        };

        handles.push(tokio::spawn(async move {
            let _permit = permit;
            let resp = client.post(&url).json(&req_body).send().await?;
            let status = resp.status();
            if !status.is_success() {
                let body = resp.text().await.unwrap_or_default();
                return Err::<IngestResponse, Box<dyn std::error::Error + Send + Sync>>(
                    format!("HTTP {}: {}", status, body).into(),
                );
            }
            let parsed = resp.json::<IngestResponse>().await?;
            Ok(parsed)
        }));
    }

    let mut inserted = 0usize;
    let mut skipped = 0usize;
    for handle in handles {
        let res = handle.await??;
        inserted += res.chunks_inserted;
        skipped += res.chunks_skipped;
    }

    let elapsed_ms = start.elapsed().as_secs_f64() * 1000.0;
    let secs = (elapsed_ms / 1000.0).max(0.001);
    println!(
        "Indexed repo='{}': files={}, chunks={} (inserted={}, skipped={}), elapsed={:.1}ms, files/sec={:.2}, chunks/sec={:.2}",
        repo_name,
        total_files,
        total_chunks,
        inserted,
        skipped,
        elapsed_ms,
        total_files as f64 / secs,
        total_chunks as f64 / secs
    );

    Ok(())
}
