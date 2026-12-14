import {
  ByokSettings,
  FileResponse,
  HealthStatus,
  IndexGithubResponse,
  RepoOut,
  SettingsTestResponse,
  SourceChunk,
} from "./types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch(`${API_BASE}/health`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}

export async function fetchRepos(): Promise<RepoOut[]> {
  const res = await fetch(`${API_BASE}/repos`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load repos: ${res.status}`);
  return res.json();
}

export async function fetchRepoFile(
  repoId: number,
  path: string
): Promise<FileResponse> {
  const params = new URLSearchParams({ path });
  const res = await fetch(`${API_BASE}/repos/${repoId}/file?${params}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Failed to load file: ${res.status}`);
  return res.json();
}

function buildProviderHeaders(settings?: ByokSettings): Record<string, string> {
  if (!settings) return {};
  const headers: Record<string, string> = {
    "X-LLM-Provider": settings.provider,
  };
  if (settings.apiKey.trim()) {
    headers["X-LLM-API-Key"] = settings.apiKey.trim();
  }
  if (settings.model.trim()) {
    headers["X-LLM-Model"] = settings.model.trim();
  }
  if (settings.baseUrl.trim()) {
    headers["X-LLM-Base-URL"] = settings.baseUrl.trim();
  }
  return headers;
}

export async function deleteRepo(repoId: number): Promise<void> {
  const res = await fetch(`${API_BASE}/repos/${repoId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(`Failed to delete repository (${res.status})`);
  }
}

export async function indexGithubRepo(
  repoUrl: string,
  repoName?: string
): Promise<IndexGithubResponse> {
  const res = await fetch(`${API_BASE}/repos/index-github`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      repo_url: repoUrl,
      repo_name: repoName?.trim() || undefined,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
    throw new Error(err.detail || `Failed to index repository (${res.status})`);
  }
  return res.json();
}

export async function testSettings(
  settings: ByokSettings
): Promise<SettingsTestResponse> {
  const res = await fetch(`${API_BASE}/settings/test`, {
    method: "POST",
    headers: buildProviderHeaders(settings),
  });
  if (!res.ok) {
    throw new Error(`Test failed: ${res.status}`);
  }
  return res.json();
}

export async function streamQuery(
  repoId: number,
  query: string,
  callbacks: {
    onSources: (sources: SourceChunk[]) => void;
    onToken: (token: string) => void;
    onDone: () => void;
  },
  settings?: ByokSettings
): Promise<void> {
  const res = await fetch(`${API_BASE}/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildProviderHeaders(settings),
    },
    body: JSON.stringify({ repo_id: repoId, query, top_k: 6 }),
  });

  if (!res.ok || !res.body) {
    throw new Error(`Query failed: ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";

    for (const block of blocks) {
      if (!block.trim()) continue;
      const lines = block.split("\n");
      let eventType = "message";
      let dataStr = "";

      for (const line of lines) {
        if (line.startsWith("event: ")) {
          eventType = line.slice(7).trim();
        } else if (line.startsWith("data: ")) {
          dataStr = line.slice(6);
        }
      }

      if (eventType === "sources" && dataStr) {
        callbacks.onSources(JSON.parse(dataStr) as SourceChunk[]);
      } else if (eventType === "token" && dataStr) {
        const parsed = JSON.parse(dataStr) as { token: string };
        callbacks.onToken(parsed.token);
      } else if (eventType === "done") {
        callbacks.onDone();
      }
    }
  }
}
