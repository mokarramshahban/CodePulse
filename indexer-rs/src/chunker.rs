use sha2::{Digest, Sha256};
use tree_sitter::{Language, Node, Parser};

use crate::models::ChunkIn;

pub fn sha256_hex(input: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    hex::encode(hasher.finalize())
}

pub fn detect_language(path: &str) -> Option<&'static str> {
    if path.ends_with(".rs") {
        Some("rust")
    } else if path.ends_with(".py") {
        Some("python")
    } else if path.ends_with(".tsx") {
        Some("tsx")
    } else if path.ends_with(".ts") {
        Some("typescript")
    } else if path.ends_with(".jsx") {
        Some("jsx")
    } else if path.ends_with(".js") {
        Some("javascript")
    } else if path.ends_with(".html") || path.ends_with(".htm") {
        Some("html")
    } else if path.ends_with(".css") {
        Some("css")
    } else if path.ends_with(".json") {
        Some("json")
    } else if path.ends_with(".md") {
        Some("markdown")
    } else {
        None
    }
}

pub fn chunk_file(path: &str, language: &str, content: &str) -> Vec<ChunkIn> {
    let mut chunks = match language {
        "rust" => extract_ast_chunks(content, tree_sitter_rust::LANGUAGE.into(), &[
            "function_item",
            "struct_item",
            "enum_item",
            "impl_item",
            "trait_item",
        ]),
        "python" => extract_ast_chunks(content, tree_sitter_python::LANGUAGE.into(), &[
            "function_definition",
            "class_definition",
        ]),
        "typescript" => extract_ast_chunks(
            content,
            tree_sitter_typescript::LANGUAGE_TYPESCRIPT.into(),
            &[
                "function_declaration",
                "class_declaration",
                "interface_declaration",
                "method_definition",
                "type_alias_declaration",
            ],
        ),
        "tsx" => extract_ast_chunks(
            content,
            tree_sitter_typescript::LANGUAGE_TSX.into(),
            &[
                "function_declaration",
                "class_declaration",
                "interface_declaration",
                "method_definition",
                "type_alias_declaration",
            ],
        ),
        "javascript" | "jsx" => extract_ast_chunks(
            content,
            tree_sitter_javascript::LANGUAGE.into(),
            &[
                "function_declaration",
                "class_declaration",
                "method_definition",
            ],
        ),
        _ => Vec::new(),
    };

    if chunks.is_empty() && !content.trim().is_empty() {
        chunks = fallback_line_chunks(path, content, 60, 10);
    }

    chunks
}

fn extract_ast_chunks(content: &str, lang: Language, target_kinds: &[&str]) -> Vec<ChunkIn> {
    let mut parser = Parser::new();
    if parser.set_language(&lang).is_err() {
        return Vec::new();
    }
    let Some(tree) = parser.parse(content, None) else {
        return Vec::new();
    };

    let mut chunks = Vec::new();
    let mut stack = vec![tree.root_node()];
    let bytes = content.as_bytes();

    while let Some(node) = stack.pop() {
        if target_kinds.contains(&node.kind()) {
            if let Ok(text) = node.utf8_text(bytes) {
                let start_line = node.start_position().row + 1;
                let end_line = node.end_position().row + 1;
                let symbol_name = extract_symbol_name(node, bytes)
                    .unwrap_or_else(|| format!("{}@L{}", node.kind(), start_line));
                chunks.push(ChunkIn {
                    symbol_name,
                    chunk_type: node.kind().to_string(),
                    start_line,
                    end_line,
                    content: text.to_string(),
                    content_hash: sha256_hex(text),
                });
            }
        }
        let mut cursor = node.walk();
        for child in node.children(&mut cursor) {
            stack.push(child);
        }
    }

    chunks.sort_by_key(|c| c.start_line);
    chunks
}

fn extract_symbol_name(node: Node, bytes: &[u8]) -> Option<String> {
    if let Some(name_node) = node.child_by_field_name("name") {
        if let Ok(name) = name_node.utf8_text(bytes) {
            return Some(name.to_string());
        }
    }
    if let Some(type_node) = node.child_by_field_name("type") {
        if let Ok(name) = type_node.utf8_text(bytes) {
            return Some(name.to_string());
        }
    }
    None
}

fn fallback_line_chunks(
    path: &str,
    content: &str,
    window: usize,
    overlap: usize,
) -> Vec<ChunkIn> {
    let lines: Vec<&str> = content.lines().collect();
    if lines.is_empty() {
        return Vec::new();
    }
    let step = window.saturating_sub(overlap).max(1);
    let mut chunks = Vec::new();
    let mut idx = 0;

    while idx < lines.len() {
        let end = (idx + window).min(lines.len());
        let slice = lines[idx..end].join("\n");
        let start_line = idx + 1;
        let end_line = end;
        chunks.push(ChunkIn {
            symbol_name: format!("{}:L{}-L{}", path, start_line, end_line),
            chunk_type: "text_window".to_string(),
            start_line,
            end_line,
            content_hash: sha256_hex(&slice),
            content: slice,
        });
        if end == lines.len() {
            break;
        }
        idx += step;
    }

    chunks
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rust_ast_extraction_and_lines() {
        let src = "fn alpha() {\n    println!(\"hi\");\n}\n\nstruct Beta {\n    x: i32,\n}\n";
        let chunks = chunk_file("src/lib.rs", "rust", src);
        assert_eq!(chunks.len(), 2);
        assert_eq!(chunks[0].symbol_name, "alpha");
        assert_eq!(chunks[0].start_line, 1);
        assert_eq!(chunks[0].end_line, 3);
        assert_eq!(chunks[1].symbol_name, "Beta");
        assert_eq!(chunks[1].start_line, 5);
        assert_eq!(chunks[1].end_line, 7);
        assert_eq!(chunks[0].content_hash, sha256_hex(&chunks[0].content));
    }

    #[test]
    fn test_python_ast_extraction() {
        let src = "class Auth:\n    def verify(self, token: str) -> bool:\n        return True\n";
        let chunks = chunk_file("auth.py", "python", src);
        let names: Vec<&str> = chunks.iter().map(|c| c.symbol_name.as_str()).collect();
        assert!(names.contains(&"Auth"));
        assert!(names.contains(&"verify"));
    }

    #[test]
    fn test_typescript_ast_extraction() {
        let src = "interface User {\n  id: string;\n}\n\nfunction greet(u: User): string {\n  return u.id;\n}\n";
        let chunks = chunk_file("user.ts", "typescript", src);
        let names: Vec<&str> = chunks.iter().map(|c| c.symbol_name.as_str()).collect();
        assert!(names.contains(&"User"));
        assert!(names.contains(&"greet"));
    }

    #[test]
    fn test_javascript_and_html_chunking() {
        let js = "function renderApp() {\n  return 1;\n}\n";
        let js_chunks = chunk_file("app.js", "javascript", js);
        assert_eq!(js_chunks.len(), 1);
        assert_eq!(js_chunks[0].symbol_name, "renderApp");

        let html = "<!doctype html>\n<html>\n<body><h1>Hi</h1></body>\n</html>\n";
        let html_chunks = chunk_file("index.html", "html", html);
        assert_eq!(html_chunks.len(), 1);
        assert_eq!(html_chunks[0].chunk_type, "text_window");
    }
}
