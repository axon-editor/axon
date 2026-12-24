/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ExternalLink, X } from "lucide-react";
import {
    type GitCommitDiffResult,
    type GitHistoryCommit,
    type GitHistoryFile,
} from "@axon-editor/shared/workspace/git";
import { useState } from "react";
import { type EditorSettings } from "@axon-editor/shared/core/settings";
import { type ExtensionThemeSyntaxStyle } from "@axon-editor/shared/extensions/extensions";
import { type ResolvedThemeTokens } from "@axon-editor/renderer/shared/lib/theme/themeTokens";
import BinaryFilePreview from "@axon-builtin-media-preview/BinaryFilePreview";
import GitDiffEditorView from "./GitDiffEditorView";

function formatCommitDate(value: string) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function getFileName(path: string) {
    return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
}

function AuthorAvatar({ commit }: { commit: GitHistoryCommit }) {
    const [failed, setFailed] = useState(false);
    const initials =
        commit.authorName
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase())
            .join("") || "?";

    const avatar =
        commit.authorAvatarUrl && !failed ? (
            <img
                src={commit.authorAvatarUrl}
                alt={commit.authorName}
                onError={() => setFailed(true)}
                className="h-8 w-8 shrink-0 rounded-full bg-[var(--axon-panel-overlay-hover)] object-cover"
            />
        ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--axon-panel-overlay-hover)] text-[11px] font-medium text-[var(--axon-info-foreground)]">
                {initials}
            </span>
        );

    if (!commit.authorProfileUrl) return avatar;

    return (
        <button
            type="button"
            aria-label={`Open ${commit.authorName}'s profile`}
            onClick={() =>
                void window.axon.openExternalLink(commit.authorProfileUrl)
            }
            className="cursor-pointer rounded-full"
        >
            {avatar}
        </button>
    );
}

interface Props {
    commit: GitHistoryCommit;
    file: GitHistoryFile;
    diff: GitCommitDiffResult;
    editorSettings: EditorSettings;
    themeSyntax: Record<string, ExtensionThemeSyntaxStyle>;
    themeTokens: ResolvedThemeTokens;
    onClose: () => void;
}

export default function GitHistoryEditor({
    commit,
    file,
    diff,
    editorSettings,
    themeSyntax,
    themeTokens,
    onClose,
}: Props) {
    return (
        <div className="flex min-h-0 flex-1 flex-col bg-[var(--axon-editor-background)]">
            <div className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] px-4">
                <div className="flex min-w-0 items-center gap-3">
                    <AuthorAvatar commit={commit} />
                    <div className="min-w-0">
                        <div className="truncate text-[12px] font-medium text-[var(--axon-editor-foreground)]">
                            {getFileName(file.path)}
                        </div>
                        <div className="truncate text-[10px] text-[var(--axon-editor-foreground)] opacity-55">
                            {commit.shortHash} · {commit.authorName} ·{" "}
                            {formatCommitDate(commit.date)}
                            {commit.authorProfileUrl ? (
                                <ExternalLink
                                    size={9}
                                    className="ml-1 inline"
                                />
                            ) : null}
                        </div>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close Git history diff"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-55 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                >
                    <X size={13} />
                </button>
            </div>

            <div className="shrink-0 border-b border-[var(--axon-panel-border)] px-4 py-3">
                <div className="text-[13px] font-medium text-[var(--axon-editor-foreground)]">
                    {commit.subject}
                </div>
                <div className="mt-1 truncate text-[11px] text-[var(--axon-editor-foreground)] opacity-55">
                    {file.oldPath
                        ? `${file.oldPath} -> ${file.path}`
                        : file.path}
                </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto">
                {diff.binary ? (
                    <BinaryFilePreview filePath={file.path} context="git" />
                ) : (
                    <GitDiffEditorView
                        filePath={file.path}
                        original={diff.baseContent ?? ""}
                        modified={diff.currentContent ?? ""}
                        editorSettings={editorSettings}
                        themeSyntax={themeSyntax}
                        themeTokens={themeTokens}
                    />
                )}
            </div>
        </div>
    );
}
