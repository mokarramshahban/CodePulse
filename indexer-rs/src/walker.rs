use ignore::WalkBuilder;
use std::fs;
use std::path::Path;

use crate::chunker::{chunk_file, detect_language, sha256_hex};
use crate::models::FileIn;

const SKIP_DIRS: &[&str] = &[".venv", "node_modules", "target", ".git", ".next", "dist"];

pub fn discover_and_chunk(root: &Path) -> Vec<FileIn> {
    let mut files = Vec::new();
    let walker = WalkBuilder::new(root)
        .hidden(false)
        .git_ignore(true)
        .filter_entry(|entry| {
            if entry.file_type().map(|ft| ft.is_dir()).unwrap_or(false) {
                if let Some(name) = entry.file_name().to_str() {
                    return !SKIP_DIRS.contains(&name);
                }
            }
            true
        })
        .build();

    for result in walker.flatten() {
        let path = result.path();
        if !path.is_file() {
            continue;
        }
        let Ok(rel) = path.strip_prefix(root) else {
            continue;
        };
        // Normalize Windows backslashes to forward slashes
        let rel_str = rel.to_string_lossy().replace('\\', "/");
        let Some(language) = detect_language(&rel_str) else {
            continue;
        };
        let Ok(content) = fs::read_to_string(path) else {
            continue; // skip binary or unreadable files
        };
        let chunks = chunk_file(&rel_str, language, &content);
        if chunks.is_empty() {
            continue;
        }
        files.push(FileIn {
            path: rel_str,
            language: language.to_string(),
            file_hash: sha256_hex(&content),
            content,
            chunks,
        });
    }

    files
}
