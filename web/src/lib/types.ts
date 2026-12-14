export interface HealthStatus {
  status: string;
  db: string;
  llm_provider?: string;
}

export interface RepoOut {
  id: number;
  name: string;
  source_url: string | null;
  last_indexed_commit: string | null;
  file_count: number;
  chunk_count: number;
}

export interface SourceChunk {
  file_path: string;
  symbol_name: string;
  chunk_type: string;
  start_line: number;
  end_line: number;
  rrf_score: number;
  latency_ms: number;
  content: string;
}

export interface FileResponse {
  repo_id: number;
  file_path: string;
  language: string;
  content: string;
  content_hash: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceChunk[];
}

export type ProviderType =
  | "mock"
  | "gemini"
  | "openai"
  | "anthropic"
  | "openai_compatible";

export interface ByokSettings {
  provider: ProviderType;
  apiKey: string;
  model: string;
  baseUrl: string;
  verified: boolean;
}

export interface SettingsTestResponse {
  ok: boolean;
  provider: string;
  message: string;
}

export interface IndexGithubResponse {
  repo_id: number;
  repo_name: string;
  files_processed: number;
  chunks_inserted: number;
  elapsed_ms: number;
}

export interface ActiveCitation {
  file_path: string;
  start_line: number;
  end_line: number;
}
