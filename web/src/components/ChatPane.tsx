"use client";

import { FormEvent, Fragment, useState } from "react";
import { ActiveCitation, ChatMessage, SourceChunk } from "@/lib/types";

interface ChatPaneProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  disabled: boolean;
  onSend: (query: string) => void;
  onSelectCitation: (citation: ActiveCitation) => void;
}

const TOKEN_RE = /(\[[^\[\]:]+:\d+-\d+\]|`[^`]+`)/g;
const CITATION_EXACT_RE = /^\[([^\[\]:]+):(\d+)-(\d+)\]$/;

function renderContentWithCitations(
  text: string,
  onSelectCitation: (citation: ActiveCitation) => void
) {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(TOKEN_RE.source, "g");

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <Fragment key={`txt-${lastIndex}`}>
          {text.slice(lastIndex, match.index)}
        </Fragment>
      );
    }
    const token = match[0];
    const citMatch = CITATION_EXACT_RE.exec(token);
    if (citMatch) {
      const filePath = citMatch[1];
      const startLine = Number(citMatch[2]);
      const endLine = Number(citMatch[3]);
      parts.push(
        <button
          key={`cit-${match.index}`}
          type="button"
          onClick={() =>
            onSelectCitation({
              file_path: filePath,
              start_line: startLine,
              end_line: endLine,
            })
          }
          className="mx-0.5 inline-flex items-center rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-xs text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors cursor-pointer align-baseline"
        >
          {filePath}:{startLine}-{endLine}
        </button>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`code-${match.index}`}
          className="mx-0.5 rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-zinc-200 border border-zinc-700/80"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(
      <Fragment key={`txt-${lastIndex}`}>{text.slice(lastIndex)}</Fragment>
    );
  }
  return parts;
}

function SourceRow({
  source,
  onSelectCitation,
}: {
  source: SourceChunk;
  onSelectCitation: (c: ActiveCitation) => void;
}) {
  return (
    <button
      type="button"
      onClick={() =>
        onSelectCitation({
          file_path: source.file_path,
          start_line: source.start_line,
          end_line: source.end_line,
        })
      }
      className="flex items-center justify-between gap-2 rounded border border-[#27272A] bg-[#111113] px-2.5 py-1.5 text-left hover:border-[#3F3F46] transition-colors cursor-pointer"
    >
      <div className="min-w-0 flex items-center gap-2">
        <span className="truncate font-mono text-xs text-[#E4E4E7]">
          {source.symbol_name}
        </span>
        <span className="truncate font-mono text-[11px] text-[#71717A]">
          {source.file_path}:{source.start_line}-{source.end_line}
        </span>
      </div>
      <span className="shrink-0 font-mono text-[11px] text-[#71717A]">
        {source.rrf_score.toFixed(4)}
      </span>
    </button>
  );
}

export function ChatPane({
  messages,
  isStreaming,
  disabled,
  onSend,
  onSelectCitation,
}: ChatPaneProps) {
  const [input, setInput] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming || disabled) return;
    onSend(trimmed);
    setInput("");
  };

  return (
    <section className="flex h-full min-h-0 flex-col border-b lg:border-b-0 lg:border-r border-zinc-800 bg-zinc-950">
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {disabled ? (
          <div className="flex h-full flex-col items-center justify-center px-6">
            <div className="max-w-md rounded-lg border border-zinc-800 bg-zinc-900/70 p-4 text-left">
              <p className="text-sm font-medium text-zinc-200">
                No repository indexed yet
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Run the Rust indexer to parse and store a codebase:
              </p>
              <pre className="mt-2.5 overflow-x-auto rounded bg-zinc-950 p-2.5 font-mono text-xs text-emerald-300 border border-zinc-800">
                cargo run --manifest-path indexer-rs/Cargo.toml -- --path . --repo-name CodePulse
              </pre>
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-zinc-500 px-6">
            <p className="text-sm font-medium text-zinc-300">
              Ask anything about the indexed codebase
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Hybrid search combines pgvector cosine similarity and PostgreSQL
              full-text search via Reciprocal Rank Fusion.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col gap-2 ${
                msg.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[90%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-emerald-600/20 text-zinc-100 border border-emerald-500/30"
                    : "bg-zinc-900 text-zinc-200 border border-zinc-800"
                }`}
              >
                {msg.role === "assistant"
                  ? renderContentWithCitations(msg.content, onSelectCitation)
                  : msg.content}
              </div>

              {msg.sources && msg.sources.length > 0 && (
                <div className="w-full max-w-[90%] space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[#71717A] px-0.5">
                    <span>{msg.sources.length} sources</span>
                    <span className="font-mono">
                      {msg.sources[0].latency_ms}ms
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    {msg.sources.map((src, idx) => (
                      <SourceRow
                        key={`${src.file_path}-${src.start_line}-${idx}`}
                        source={src}
                        onSelectCitation={onSelectCitation}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-zinc-800 bg-zinc-950 p-3 flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            disabled
              ? "Select a repository first..."
              : "Ask about functions, structs, or architecture..."
          }
          disabled={disabled || isStreaming}
          className="flex-1 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500 focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || isStreaming || !input.trim()}
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-40 transition-colors cursor-pointer"
        >
          {isStreaming ? "Streaming..." : "Ask"}
        </button>
      </form>
    </section>
  );
}
