"use client";

import { useState } from "react";
import { RepoOut } from "@/lib/types";

interface TopBarProps {
  repos: RepoOut[];
  selectedRepoId: number | null;
  onSelectRepo: (id: number) => void;
  onDeleteRepo: (id: number) => Promise<void>;
  apiHealthy: boolean | null;
  activeProvider: string;
  verified: boolean;
  onOpenSettings: () => void;
  onOpenIndexRepo: () => void;
}

function formatProviderLabel(p: string): string {
  switch (p.toLowerCase()) {
    case "gemini":
      return "Gemini";
    case "openai":
      return "OpenAI";
    case "anthropic":
      return "Claude";
    case "openai_compatible":
      return "Custom";
    default:
      return "Mock";
  }
}

export function TopBar({
  repos,
  selectedRepoId,
  onSelectRepo,
  onDeleteRepo,
  apiHealthy,
  activeProvider,
  verified,
  onOpenSettings,
  onOpenIndexRepo,
}: TopBarProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const isMock = activeProvider.toLowerCase() === "mock";
  const label = formatProviderLabel(activeProvider);

  let dotClass = "bg-amber-400 animate-pulse";
  let statusText = "Connecting";
  if (apiHealthy === false) {
    dotClass = "bg-rose-500";
    statusText = "API Offline";
  } else if (apiHealthy === true) {
    if (isMock) {
      dotClass = "bg-zinc-400";
      statusText = "Mock · Demo";
    } else if (verified) {
      dotClass = "bg-emerald-500";
      statusText = `${label} · Connected`;
    } else {
      dotClass = "bg-amber-400";
      statusText = `${label} · Unverified`;
    }
  }
  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#27272A] bg-[#09090B] px-4">
      <div className="flex items-center gap-2.5">
        <svg
          width="20"
          height="20"
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect width="32" height="32" rx="6" fill="#111113" />
          <rect x="0.5" y="0.5" width="31" height="31" rx="5.5" stroke="#27272A" />
          <path
            d="M11 10L6.5 16L11 22"
            stroke="#E4E4E7"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M21 10L25.5 16L21 22"
            stroke="#E4E4E7"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14 16H15.5L16.5 12.5L18 19.5L19 16H20"
            stroke="#10B981"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="text-sm font-semibold tracking-tight text-[#F4F4F5]">
          CodePulse
        </span>
      </div>

      <div className="flex items-center gap-3">
        <select
          id="repo-select"
          aria-label="Repository"
          value={selectedRepoId ?? ""}
          onChange={(e) => onSelectRepo(Number(e.target.value))}
          disabled={repos.length === 0}
          className="h-7 rounded border border-[#27272A] bg-[#111113] px-2.5 font-mono text-xs text-[#E4E4E7] focus:border-[#52525B] focus:outline-none disabled:opacity-50"
        >
          {repos.length === 0 ? (
            <option value="">No repositories</option>
          ) : (
            repos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} · {r.file_count} {r.file_count === 1 ? "file" : "files"},{" "}
                {r.chunk_count} {r.chunk_count === 1 ? "chunk" : "chunks"}
              </option>
            ))
          )}
        </select>

        {selectedRepoId !== null && (
          confirmDelete ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await onDeleteRepo(selectedRepoId);
                    setConfirmDelete(false);
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="flex h-7 items-center rounded border border-rose-500/40 bg-rose-500/15 px-2 text-xs font-medium text-rose-300 hover:bg-rose-500/25 disabled:opacity-40 cursor-pointer"
              >
                {deleting ? "Deleting..." : "Confirm"}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="flex h-7 items-center rounded border border-[#27272A] bg-[#111113] px-2 text-xs text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete repository"
              title="Delete repository"
              className="flex h-7 w-7 items-center justify-center rounded border border-[#27272A] bg-[#111113] text-[#71717A] hover:border-rose-500/40 hover:text-rose-400 transition-colors cursor-pointer"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
            </button>
          )
        )}

        <button
          type="button"
          onClick={onOpenIndexRepo}
          className="flex h-7 items-center rounded border border-[#27272A] bg-[#111113] px-2.5 text-xs font-medium text-[#E4E4E7] hover:border-[#3F3F46] transition-colors cursor-pointer"
        >
          + Index Repo
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title="Configure API provider"
          className="flex h-7 items-center gap-1.5 rounded border border-[#27272A] bg-[#111113] px-2.5 text-xs text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#F4F4F5] transition-colors cursor-pointer"
        >
          <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
          <span>{statusText}</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Settings"
          title="Settings"
          className="flex h-7 w-7 items-center justify-center rounded border border-[#27272A] bg-[#111113] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#F4F4F5] transition-colors cursor-pointer"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>
    </header>
  );
}
