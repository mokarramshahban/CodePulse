"use client";

import { useEffect, useState } from "react";
import { ChatPane } from "@/components/ChatPane";
import { CodeViewer } from "@/components/CodeViewer";
import { IndexRepoModal } from "@/components/IndexRepoModal";
import { SettingsModal } from "@/components/SettingsModal";
import { TopBar } from "@/components/TopBar";
import {
  deleteRepo,
  fetchHealth,
  fetchRepoFile,
  fetchRepos,
  streamQuery,
} from "@/lib/api";
import {
  clearSettings,
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
} from "@/lib/settings";
import {
  ActiveCitation,
  ByokSettings,
  ChatMessage,
  FileResponse,
  RepoOut,
} from "@/lib/types";

export default function Home() {
  const [repos, setRepos] = useState<RepoOut[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [apiHealthy, setApiHealthy] = useState<boolean | null>(null);
  const [serverProvider, setServerProvider] = useState<string>("mock");
  const [byok, setByok] = useState<ByokSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const [activeFile, setActiveFile] = useState<FileResponse | null>(null);
  const [activeCitation, setActiveCitation] = useState<ActiveCitation | null>(
    null
  );
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    setByok(loadSettings());

    fetchHealth()
      .then((h) => {
        setApiHealthy(true);
        setServerProvider(h.llm_provider ?? "mock");
      })
      .catch(() => {
        setApiHealthy(false);
      });

    fetchRepos()
      .then((list) => {
        setRepos(list);
        if (list.length > 0) {
          setSelectedRepoId(list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectCitation = async (citation: ActiveCitation) => {
    if (selectedRepoId === null) return;
    setActiveCitation(citation);
    setFileLoading(true);
    setFileError(null);
    try {
      const file = await fetchRepoFile(selectedRepoId, citation.file_path);
      setActiveFile(file);
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : "Failed to load file"
      );
    } finally {
      setFileLoading(false);
    }
  };

  const handleSend = async (query: string) => {
    if (selectedRepoId === null) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: query,
    };
    const assistantId = `a-${Date.now()}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      sources: [],
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setIsStreaming(true);

    try {
      await streamQuery(
        selectedRepoId,
        query,
        {
          onSources: (sources) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, sources } : m
              )
            );
          },
          onToken: (token) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: m.content + token }
                  : m
              )
            );
          },
          onDone: () => {
            setIsStreaming(false);
          },
        },
        byok
      );
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content:
                  err instanceof Error
                    ? `Error: ${err.message}`
                    : "Query failed",
              }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <div className="flex h-screen flex-col bg-zinc-950 text-zinc-100">
      <TopBar
        repos={repos}
        selectedRepoId={selectedRepoId}
        onSelectRepo={(id) => {
          setSelectedRepoId(id);
          setActiveFile(null);
          setActiveCitation(null);
        }}
        onDeleteRepo={async (id) => {
          await deleteRepo(id);
          const list = await fetchRepos();
          setRepos(list);
          setSelectedRepoId(list.length > 0 ? list[0].id : null);
          setActiveFile(null);
          setActiveCitation(null);
          setMessages([]);
        }}
        apiHealthy={apiHealthy}
        activeProvider={byok.provider !== "mock" ? byok.provider : serverProvider}
        verified={byok.verified}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenIndexRepo={() => setIndexOpen(true)}
      />

      <main className="grid flex-1 min-h-0 grid-rows-2 lg:grid-rows-1 lg:grid-cols-2 overflow-hidden">
        <ChatPane
          messages={messages}
          isStreaming={isStreaming}
          disabled={selectedRepoId === null}
          onSend={handleSend}
          onSelectCitation={handleSelectCitation}
        />
        <CodeViewer
          file={activeFile}
          citation={activeCitation}
          loading={fileLoading}
          error={fileError}
        />
      </main>

      <SettingsModal
        key={settingsOpen ? "open" : "closed"}
        open={settingsOpen}
        initialSettings={byok}
        onClose={() => setSettingsOpen(false)}
        onSave={(next) => {
          saveSettings(next);
          setByok(next);
        }}
        onClear={() => {
          const cleared = clearSettings();
          setByok(cleared);
        }}
      />

      <IndexRepoModal
        open={indexOpen}
        onClose={() => setIndexOpen(false)}
        onIndexed={(res) => {
          fetchRepos()
            .then((list) => {
              setRepos(list);
              setSelectedRepoId(res.repo_id);
              setActiveFile(null);
              setActiveCitation(null);
            })
            .catch(() => {});
        }}
      />
    </div>
  );
}
