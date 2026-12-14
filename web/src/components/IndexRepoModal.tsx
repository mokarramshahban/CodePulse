"use client";

import { FormEvent, useState } from "react";
import { indexGithubRepo } from "@/lib/api";
import { IndexGithubResponse } from "@/lib/types";

interface IndexRepoModalProps {
  open: boolean;
  onClose: () => void;
  onIndexed: (res: IndexGithubResponse) => void;
}

export function IndexRepoModal({
  open,
  onClose,
  onIndexed,
}: IndexRepoModalProps) {
  const [repoUrl, setRepoUrl] = useState("");
  const [repoName, setRepoName] = useState("");
  const [indexing, setIndexing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const isValidUrl = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/.test(
    repoUrl.trim()
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidUrl || indexing) return;
    setIndexing(true);
    setError(null);
    try {
      const res = await indexGithubRepo(repoUrl.trim(), repoName);
      onIndexed(res);
      setRepoUrl("");
      setRepoName("");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to index repository"
      );
    } finally {
      setIndexing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-lg border border-[#27272A] bg-[#111113] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#27272A] pb-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F4F4F5]">
              Index GitHub Repository
            </h2>
            <p className="text-xs text-[#A1A1AA]">
              Shallow-clone and parse AST chunks into PostgreSQL
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={indexing}
            className="rounded px-2 py-1 text-xs text-[#A1A1AA] hover:bg-[#27272A] hover:text-[#F4F4F5] disabled:opacity-40 cursor-pointer"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="gh-url-input"
              className="block text-xs font-medium text-[#E4E4E7]"
            >
              GitHub URL
            </label>
            <input
              id="gh-url-input"
              type="text"
              value={repoUrl}
              onChange={(e) => {
                setRepoUrl(e.target.value);
                setError(null);
              }}
              placeholder="https://github.com/owner/repo"
              disabled={indexing}
              className="mt-1.5 w-full rounded border border-[#27272A] bg-[#09090B] px-3 py-2 font-mono text-xs text-[#F4F4F5] placeholder-[#52525B] focus:border-[#52525B] focus:outline-none disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="gh-name-input"
              className="block text-xs font-medium text-[#E4E4E7]"
            >
              Display Name <span className="text-[#71717A]">(optional)</span>
            </label>
            <input
              id="gh-name-input"
              type="text"
              value={repoName}
              onChange={(e) => setRepoName(e.target.value)}
              placeholder="owner/repo"
              disabled={indexing}
              className="mt-1.5 w-full rounded border border-[#27272A] bg-[#09090B] px-3 py-2 font-mono text-xs text-[#F4F4F5] placeholder-[#52525B] focus:border-[#52525B] focus:outline-none disabled:opacity-50"
            />
          </div>

          {error && (
            <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#27272A] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={indexing}
              className="rounded border border-[#27272A] px-3 py-1.5 text-xs text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-40 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValidUrl || indexing}
              className="rounded bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
            >
              {indexing ? "Cloning & Indexing..." : "Index Repository"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
