/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { GitCommitHorizontal, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { type GitHistoryResult } from "@axon-editor/shared/workspace/git";

interface Props {
  filePath: string;
  folderPath: string | null;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

export default function FileTimelinePopover({ filePath, folderPath }: Props) {
  const [history, setHistory] = useState<GitHistoryResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    if (!folderPath) {
      setHistory(null);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    void window.axon.getGitHistory(folderPath, filePath).then((result) => {
      if (cancelled) return;
      setHistory(result);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [filePath, folderPath]);

  return (
    <div className="absolute left-3 top-10 z-30 w-[min(28rem,calc(100vw-2rem))] overflow-hidden rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] shadow-2xl">
      <div className="border-b border-[var(--axon-panel-border)] px-3 py-2">
        <div className="text-[11px] font-medium text-[var(--axon-editor-foreground)]">File timeline</div>
        <div className="mt-0.5 truncate text-[10px] text-[var(--axon-editor-foreground)] opacity-50">{filePath}</div>
      </div>
      {loading && (
        <div className="flex items-center gap-2 px-3 py-4 text-[11px] opacity-60">
          <LoaderCircle size={13} className="animate-spin" /> Loading file history…
        </div>
      )}
      {!loading && (!history?.isRepository || history.commits.length === 0) && (
        <div className="px-3 py-4 text-[11px] opacity-60">No Git history found for this file.</div>
      )}
      {!loading && history !== null && history.commits.length > 0 && (
        <div className="max-h-72 overflow-auto py-1">
          {history.commits.slice(0, 20).map((commit) => (
            <div key={commit.hash} className="flex gap-2 px-3 py-2 hover:bg-[var(--axon-panel-overlay-hover)]">
              <GitCommitHorizontal size={13} className="mt-0.5 shrink-0 text-[var(--axon-syntax-function)]" />
              <div className="min-w-0">
                <div className="truncate text-[11px] text-[var(--axon-editor-foreground)]">{commit.subject}</div>
                <div className="mt-0.5 text-[10px] text-[var(--axon-editor-foreground)] opacity-50">
                  {commit.authorName} · {formatDate(commit.date)} · {commit.shortHash}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
