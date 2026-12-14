"use client";

import { useEffect, useRef, useState } from "react";
import { Highlight, themes } from "prism-react-renderer";
import { ActiveCitation, FileResponse } from "@/lib/types";

interface CodeViewerProps {
  file: FileResponse | null;
  citation: ActiveCitation | null;
  loading: boolean;
  error: string | null;
}

function mapPrismLanguage(lang: string): string {
  switch (lang.toLowerCase()) {
    case "python":
      return "python";
    case "rust":
      return "rust";
    case "typescript":
      return "typescript";
    case "tsx":
      return "tsx";
    case "markdown":
      return "markdown";
    default:
      return "typescript";
  }
}

export function CodeViewer({ file, citation, loading, error }: CodeViewerProps) {
  const highlightRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (highlightRef.current) {
      highlightRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [file?.file_path, citation?.start_line, citation?.end_line]);

  if (loading) {
    return (
      <section className="flex h-full min-h-0 items-center justify-center bg-zinc-950 text-xs text-zinc-400">
        Loading file...
      </section>
    );
  }

  if (error) {
    return (
      <section className="flex h-full min-h-0 items-center justify-center bg-zinc-950 text-xs text-rose-400 px-6 text-center">
        {error}
      </section>
    );
  }

  if (!file) {
    return (
      <section className="flex h-full min-h-0 flex-col items-center justify-center bg-zinc-950 text-center px-6 text-zinc-500">
        <p className="text-sm font-medium text-zinc-300">Code Viewer</p>
        <p className="mt-1 text-xs text-zinc-500">
          Click any citation badge or source card to inspect the exact lines in
          context.
        </p>
      </section>
    );
  }

  const prismLang = mapPrismLanguage(file.language);

  return (
    <section className="flex h-full min-h-0 flex-col bg-zinc-950 overflow-hidden">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#27272A] bg-[#111113] px-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="truncate font-mono text-xs text-[#E4E4E7]">
            {file.file_path}
          </span>
          <span className="rounded border border-[#27272A] bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] text-[#71717A]">
            {file.language}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {citation && (
            <span className="font-mono text-[11px] text-emerald-400">
              L{citation.start_line}–{citation.end_line}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(file.content);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="rounded border border-[#27272A] bg-[#09090B] px-2 py-0.5 text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto font-mono text-xs leading-6">
        <Highlight
          theme={themes.nightOwl}
          code={file.content}
          language={prismLang}
        >
          {({ tokens, getLineProps, getTokenProps }) => (
            <div className="py-2">
              {tokens.map((line, i) => {
                const lineNum = i + 1;
                const isHighlighted =
                  citation !== null &&
                  lineNum >= citation.start_line &&
                  lineNum <= citation.end_line;
                const isFirstHighlight =
                  citation !== null && lineNum === citation.start_line;
                const lineProps = getLineProps({ line });

                return (
                  <div
                    key={lineNum}
                    ref={isFirstHighlight ? highlightRef : undefined}
                    {...lineProps}
                    className={`flex px-3 ${
                      isHighlighted
                        ? "bg-emerald-500/15 border-l-2 border-emerald-400"
                        : "hover:bg-zinc-900/50 border-l-2 border-transparent"
                    }`}
                  >
                    <span className="w-12 shrink-0 select-none pr-4 text-right text-zinc-600">
                      {lineNum}
                    </span>
                    <span className="whitespace-pre">
                      {line.map((token, key) => (
                        <span key={key} {...getTokenProps({ token })} />
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Highlight>
      </div>
    </section>
  );
}
