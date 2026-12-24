/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { GitCommitHorizontal, LoaderCircle, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { type GitHistoryResult } from "@axon-editor/shared/workspace/git";
import type { LocalHistorySnapshot } from "@axon-editor/shared/editor/history/localHistory";
import type { EditorSettings } from "@axon-editor/shared/core/settings";
import type { ExtensionThemeSyntaxStyle } from "@axon-editor/shared/extensions/extensions";
import type { ResolvedThemeTokens } from "@axon-editor/renderer/shared/lib/theme/themeTokens";
import GitDiffEditorView from "@axon-builtin-git/git/editor/GitDiffEditorView";

interface Props {
    filePath: string;
    folderPath: string | null;
    onRestoreContent: (content: string) => void;
    currentContent: string;
    editorSettings: EditorSettings;
    themeSyntax: Record<string, ExtensionThemeSyntaxStyle>;
    themeTokens: ResolvedThemeTokens;
}

function formatDate(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleDateString([], {
              month: "short",
              day: "numeric",
              year: "numeric",
          });
}

export default function FileTimelinePopover({
    filePath,
    folderPath,
    onRestoreContent,
    currentContent,
    editorSettings,
    themeSyntax,
    themeTokens,
}: Props) {
    const [history, setHistory] = useState<GitHistoryResult | null>(null);
    const [localHistory, setLocalHistory] = useState<LocalHistorySnapshot[]>(
        [],
    );
    const [activeTab, setActiveTab] = useState<"local" | "git">("local");
    const [selectedSnapshot, setSelectedSnapshot] =
        useState<LocalHistorySnapshot | null>(null);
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

        void Promise.all([
            window.axon.getGitHistory(folderPath, filePath),
            window.axon.listLocalHistory(folderPath, filePath),
        ])
            .then(([gitResult, localResult]) => {
                if (cancelled) return;
                setHistory(gitResult);
                setLocalHistory(localResult);
                setLoading(false);
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                console.error("failed to load file timeline:", error);
                setHistory(null);
                setLocalHistory([]);
                setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [filePath, folderPath]);

    return (
        <div className="absolute left-1/2 top-10 z-30 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] shadow-2xl">
            <div className="border-b border-[var(--axon-panel-border)] px-3 py-2">
                <div className="text-[11px] font-medium text-[var(--axon-editor-foreground)]">
                    File timeline
                </div>
                <div className="mt-0.5 truncate text-[10px] text-[var(--axon-editor-foreground)] opacity-50">
                    {filePath}
                </div>
            </div>
            {!loading && (
                <div className="flex border-b border-[var(--axon-panel-border)] p-1">
                    <button
                        type="button"
                        className={`flex-1 rounded px-2 py-1.5 text-[11px] transition-colors ${activeTab === "local" ? "bg-[var(--axon-panel-overlay-hover)] text-[var(--axon-editor-foreground)]" : "opacity-55 hover:opacity-100"}`}
                        onClick={() => setActiveTab("local")}
                    >
                        Local
                    </button>
                    <button
                        type="button"
                        className={`flex-1 rounded px-2 py-1.5 text-[11px] transition-colors ${activeTab === "git" ? "bg-[var(--axon-panel-overlay-hover)] text-[var(--axon-editor-foreground)]" : "opacity-55 hover:opacity-100"}`}
                        onClick={() => setActiveTab("git")}
                    >
                        Git
                    </button>
                </div>
            )}
            {loading && (
                <div className="flex items-center gap-2 px-3 py-4 text-[11px] opacity-60">
                    <LoaderCircle size={13} className="animate-spin" /> Loading
                    file history…
                </div>
            )}
            {!loading && activeTab === "local" && localHistory.length > 0 && (
                <div className="border-b border-[var(--axon-panel-border)] px-3 py-2">
                    <div className="max-h-40 overflow-auto">
                        {localHistory.map((snapshot) => (
                            <button
                                key={snapshot.id}
                                type="button"
                                className={`flex w-full items-center gap-2 rounded px-1.5 py-1.5 text-left hover:bg-[var(--axon-panel-overlay-hover)] ${selectedSnapshot?.id === snapshot.id ? "bg-[var(--axon-panel-overlay-hover)]" : ""}`}
                                onClick={() => setSelectedSnapshot(snapshot)}
                                title="Preview this local snapshot"
                            >
                                <RotateCcw
                                    size={12}
                                    className="shrink-0 text-[var(--axon-syntax-function)]"
                                />
                                <span className="min-w-0 flex-1 truncate text-[11px]">
                                    {formatDate(snapshot.createdAt)} ·{" "}
                                    {new Date(
                                        snapshot.createdAt,
                                    ).toLocaleTimeString([], {
                                        hour: "numeric",
                                        minute: "2-digit",
                                    })}
                                </span>
                                <span className="text-[10px] opacity-45">
                                    Preview
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            )}
            {!loading && activeTab === "local" && localHistory.length === 0 && (
                <div className="px-3 py-4 text-[11px] opacity-60">
                    No local snapshots yet.
                </div>
            )}
            {!loading &&
                activeTab === "git" &&
                (!history?.isRepository || history.commits.length === 0) && (
                    <div className="px-3 py-4 text-[11px] opacity-60">
                        No Git history found for this file.
                    </div>
                )}
            {!loading &&
                activeTab === "git" &&
                history !== null &&
                history.commits.length > 0 && (
                    <div className="max-h-72 overflow-auto py-1">
                        {history.commits.slice(0, 20).map((commit) => (
                            <div
                                key={commit.hash}
                                className="flex gap-2 px-3 py-2 hover:bg-[var(--axon-panel-overlay-hover)]"
                            >
                                <GitCommitHorizontal
                                    size={13}
                                    className="mt-0.5 shrink-0 text-[var(--axon-syntax-function)]"
                                />
                                <div className="min-w-0">
                                    <div className="truncate text-[11px] text-[var(--axon-editor-foreground)]">
                                        {commit.subject}
                                    </div>
                                    <div className="mt-0.5 text-[10px] text-[var(--axon-editor-foreground)] opacity-50">
                                        {commit.authorName} ·{" "}
                                        {formatDate(commit.date)} ·{" "}
                                        {commit.shortHash}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            {selectedSnapshot &&
                createPortal(
                    <div
                        data-axon-history-modal="true"
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6"
                        onMouseDown={(event) => {
                            if (event.target === event.currentTarget)
                                setSelectedSnapshot(null);
                        }}
                    >
                        <div className="flex max-h-[82vh] w-[min(72rem,calc(100vw-3rem))] flex-col overflow-hidden rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] shadow-2xl">
                            <div className="flex items-center justify-between border-b border-[var(--axon-panel-border)] px-4 py-3">
                                <div>
                                    <div className="text-[12px] font-medium">
                                        Local snapshot preview
                                    </div>
                                    <div className="mt-0.5 text-[10px] opacity-50">
                                        {formatDate(selectedSnapshot.createdAt)}{" "}
                                        · Compare before restoring
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    aria-label="Close snapshot preview"
                                    className="rounded p-1 opacity-60 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                                    onClick={() => setSelectedSnapshot(null)}
                                >
                                    <X size={15} />
                                </button>
                            </div>
                            <div className="h-[60vh] min-h-0 bg-[var(--axon-editor-background)]">
                                <GitDiffEditorView
                                    filePath={filePath}
                                    original={selectedSnapshot.content}
                                    modified={currentContent}
                                    editorSettings={editorSettings}
                                    themeSyntax={themeSyntax}
                                    themeTokens={themeTokens}
                                />
                            </div>
                            <div className="flex justify-end gap-2 border-t border-[var(--axon-panel-border)] px-4 py-3">
                                <button
                                    type="button"
                                    className="rounded px-3 py-1.5 text-[11px] opacity-70 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                                    onClick={() => setSelectedSnapshot(null)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className="rounded bg-[var(--axon-syntax-function)] px-3 py-1.5 text-[11px] text-[var(--axon-editor-background)] hover:opacity-90"
                                    onClick={() => {
                                        onRestoreContent(
                                            selectedSnapshot.content,
                                        );
                                        setSelectedSnapshot(null);
                                    }}
                                >
                                    Restore snapshot
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body,
                )}
        </div>
    );
}
