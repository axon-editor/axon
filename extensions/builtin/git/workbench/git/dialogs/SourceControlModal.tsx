/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    lazy,
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import {
    Check,
    Copy,
    FileText,
    GitBranch,
    GitGraph as GitGraphIcon,
    Minus,
    Plus,
    RefreshCw,
    X,
} from "lucide-react";
import {
    type GitChange,
    type GitDiffResult,
    type GitStatusResult,
} from "@axon-editor/shared/workspace/git";
import { type EditorSettings } from "@axon-editor/shared/core/settings";
import { type ExtensionThemeSyntaxStyle } from "@axon-editor/shared/extensions/extensions";
import { type ResolvedThemeTokens } from "@axon-editor/renderer/shared/lib/theme/themeTokens";
import Tooltip from "@axon-editor/renderer/shared/components/primitives/Tooltip";
import {
    PanelResizeHandle,
    useResizablePanel,
} from "@axon-editor/renderer/shared/hooks/useResizablePanel";
import MediaPreview, {
    isMediaFile,
} from "@axon-builtin-media-preview/MediaPreview";
import BinaryFilePreview from "@axon-builtin-media-preview/BinaryFilePreview";
import { isPdfFile } from "@axon-builtin-pdf-preview/lib/pdfFiles";
import { isKnownBinaryFile } from "@axon-editor/shared/editor/documents/binaryFiles";
import GitDiffEditorView from "../editor/GitDiffEditorView";
import GitWorkflowPanel from "../panel/GitWorkflowPanel";
import GitConfirmationDialog from "./GitConfirmationDialog";
import {
    commitSourceControlChanges,
    copyGitText,
    loadSourceControlDiff,
    runSourceControlAction,
    runSourceControlBatchAction,
    type GitMutationAction,
} from "../lib/sourceControlApi";
import { ChangeGroup } from "./sourceControl/ChangeGroup";
import {
    changeLabel,
    getChangeSide,
    getFileName,
    sameGitChange,
} from "./sourceControl/changeUtils";

interface Props {
    folderPath: string | null;
    open: boolean;
    status: GitStatusResult | null;
    onClose: () => void;
    onOpenFile: (path: string) => void;
    onOpenDiff: (path: string) => void;
    onOpenGraph: () => void;
    onGitStatusChanged: () => Promise<void>;
    editorSettings: EditorSettings;
    themeSyntax: Record<string, ExtensionThemeSyntaxStyle>;
    themeTokens: ResolvedThemeTokens;
    onOutput: (
        message: string,
        level?: "info" | "success" | "warning" | "error",
    ) => void;
}

const PdfPreview = lazy(() => import("@axon-builtin-pdf-preview/PdfPreview"));

function SourceControlSkeleton() {
    return (
        <div className="space-y-3 px-3 py-2">
            {[0, 1, 2, 3, 4].map((item) => (
                <div key={item} className="grid grid-cols-[24px_1fr] gap-2">
                    <div className="h-5 animate-pulse rounded bg-[var(--axon-panel-overlay-hover)]" />
                    <div className="min-w-0 space-y-1.5">
                        <div className="h-3 w-3/4 animate-pulse rounded bg-[var(--axon-panel-overlay-hover)]" />
                        <div className="h-2.5 w-full animate-pulse rounded bg-[var(--axon-panel-overlay-hover)]" />
                    </div>
                </div>
            ))}
        </div>
    );
}

function DiffSkeleton() {
    return (
        <div className="space-y-2 px-4 py-3">
            {[0, 1, 2, 3, 4, 5].map((item) => (
                <div key={item} className="grid grid-cols-[1fr_1fr] gap-3">
                    <div className="h-4 animate-pulse rounded bg-[var(--axon-panel-overlay-hover)]" />
                    <div className="h-4 animate-pulse rounded bg-[var(--axon-panel-overlay-hover)]" />
                </div>
            ))}
        </div>
    );
}

export default function SourceControlModal({
    folderPath,
    open,
    status,
    onClose,
    onOpenFile,
    onOpenDiff,
    onOpenGraph,
    onGitStatusChanged,
    editorSettings,
    themeSyntax,
    themeTokens,
    onOutput,
}: Props) {
    const [selectedChange, setSelectedChange] = useState<GitChange | null>(
        null,
    );
    const [diff, setDiff] = useState<GitDiffResult | null>(null);
    const [loadingStatus, setLoadingStatus] = useState(false);
    const [loadingDiff, setLoadingDiff] = useState(false);
    const [runningAction, setRunningAction] = useState<string | null>(null);
    const [copiedAction, setCopiedAction] = useState<string | null>(null);
    const [commitMessage, setCommitMessage] = useState("");
    const [committing, setCommitting] = useState(false);
    const [pendingConfirmation, setPendingConfirmation] = useState<{
        confirmLabel: string;
        description: string;
        title: string;
        run: () => void;
    } | null>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const resize = useResizablePanel(panelRef, "git-source-control-modal");
    const onOutputRef = useRef(onOutput);
    const onGitStatusChangedRef = useRef(onGitStatusChanged);
    // Status loading is keyed only by the workspace. Output is a notification
    // sink supplied by the workbench, and its function identity can change when
    // adding an output entry rerenders that parent. Reading the latest callback
    // through a ref keeps messages current without turning that notification
    // rerender into another Git request and an infinite refresh/output cycle.
    onOutputRef.current = onOutput;
    onGitStatusChangedRef.current = onGitStatusChanged;
    const selectedChangeIsMedia = selectedChange
        ? isMediaFile(selectedChange.absolutePath)
        : false;
    const selectedChangeIsPdf = selectedChange
        ? isPdfFile(selectedChange.absolutePath)
        : false;
    const selectedChangeIsKnownBinary = selectedChange
        ? isKnownBinaryFile(selectedChange.absolutePath)
        : false;
    const selectedChangeIsDeleted =
        selectedChange?.indexState === "deleted" ||
        selectedChange?.worktreeState === "deleted";

    const stagedChanges = useMemo(
        () => status?.changes.filter((change) => change.staged) ?? [],
        [status],
    );
    const unstagedChanges = useMemo(
        () => status?.changes.filter((change) => change.unstaged) ?? [],
        [status],
    );

    const refreshStatus = useCallback(async () => {
        if (!folderPath) return;

        setLoadingStatus(true);
        try {
            await onGitStatusChangedRef.current();
        } catch (err) {
            console.error("failed to load git status:", err);
            onOutputRef.current("Failed to load Git status.", "error");
        } finally {
            setLoadingStatus(false);
        }
    }, [folderPath]);

    useEffect(() => {
        setSelectedChange((currentChange) => {
            if (!currentChange) return status?.changes[0] ?? null;
            const nextChange =
                status?.changes.find(
                    (change) => change.path === currentChange.path,
                ) ??
                status?.changes[0] ??
                null;
            return nextChange && sameGitChange(currentChange, nextChange)
                ? currentChange
                : nextChange;
        });
    }, [status]);

    const runAction = async (
        change: GitChange,
        action: GitMutationAction,
        confirmed = false,
    ) => {
        if (!folderPath) return;
        if (action === "discard" && !confirmed) {
            // Native browser confirmation prompts cannot inherit Axon's active theme.
            // I defer the destructive operation into the themed dialog instead, then
            // re-enter this function with an explicit confirmation so the mutation
            // path remains shared with stage and unstage.
            setPendingConfirmation({
                title: "Discard file changes?",
                description: `Discard unstaged changes in ${change.path}? This cannot be undone.`,
                confirmLabel: "Discard Changes",
                run: () => void runAction(change, action, true),
            });
            return;
        }

        const actionId = `${action}:${change.path}`;
        setRunningAction(actionId);
        try {
            const result = await runSourceControlAction(
                folderPath,
                change,
                action,
            );
            onOutput(result.message, result.ok ? "success" : "error");
            await refreshStatus();
        } catch (err) {
            console.error("git action failed:", err);
            onOutput(`Failed to ${action} ${change.path}.`, "error");
        } finally {
            setRunningAction(null);
        }
    };

    const runBatchAction = async (
        changes: GitChange[],
        action: GitMutationAction,
        confirmed = false,
    ) => {
        if (!folderPath || changes.length === 0) return;
        if (action === "discard" && !confirmed) {
            setPendingConfirmation({
                title: "Discard all unstaged changes?",
                description: `Discard unstaged changes in ${changes.length} file${changes.length === 1 ? "" : "s"}? This cannot be undone.`,
                confirmLabel: "Discard All",
                run: () => void runBatchAction(changes, action, true),
            });
            return;
        }

        setRunningAction(`${action}:all`);
        try {
            const actionableChanges = await runSourceControlBatchAction(
                folderPath,
                changes,
                action,
            );
            onOutput(
                `${action === "stage" ? "Staged" : action === "unstage" ? "Unstaged" : "Discarded"} ${actionableChanges.length} file${actionableChanges.length === 1 ? "" : "s"}.`,
                "success",
            );
            await refreshStatus();
        } catch (err) {
            console.error("git batch action failed:", err);
            onOutput(`Failed to ${action} selected Git changes.`, "error");
        } finally {
            setRunningAction(null);
        }
    };

    const commitStagedChanges = async () => {
        if (!folderPath) return;
        setCommitting(true);
        try {
            const result = await commitSourceControlChanges(
                folderPath,
                commitMessage,
            );
            onOutput(result.message, result.ok ? "success" : "error");
            if (result.ok) {
                setCommitMessage("");
                await refreshStatus();
            }
        } catch (err) {
            console.error("git commit failed:", err);
            onOutput("Failed to commit staged changes.", "error");
        } finally {
            setCommitting(false);
        }
    };

    const markCopied = (action: string) => {
        setCopiedAction(action);
        window.setTimeout(() => {
            setCopiedAction((currentAction) =>
                currentAction === action ? null : currentAction,
            );
        }, 1400);
    };

    const closeActivePreview = () => {
        setSelectedChange(null);
        setDiff(null);
    };

    const copySelectedDiff = async () => {
        if (!selectedChange || !diff || diff.binary) return;

        const context = [
            "Axon Git Context",
            `File: ${selectedChange.path}`,
            `Status: ${changeLabel(selectedChange)}`,
            "",
            "```diff",
            diff.diff.trim() || "No diff available.",
            "```",
        ].join("\n");

        try {
            await copyGitText(context);
            markCopied("selected");
            onOutput(
                `Copied diff context for ${selectedChange.path}.`,
                "success",
            );
        } catch (err) {
            console.error("failed to copy selected git diff:", err);
            onOutput(
                `Failed to copy diff context for ${selectedChange.path}.`,
                "error",
            );
        }
    };

    const copyAllDiffs = async () => {
        if (!folderPath || !status?.changes.length) return;

        try {
            const sections = await Promise.all(
                status.changes.map(async (change) => {
                    const result = await loadSourceControlDiff(
                        folderPath,
                        change,
                    );

                    return [
                        `File: ${change.path}`,
                        `Status: ${changeLabel(change, getChangeSide(change))}`,
                        "",
                        "```diff",
                        result.binary
                            ? "Binary file changed; line diff unavailable."
                            : result.diff.trim() || "No diff available.",
                        "```",
                    ].join("\n");
                }),
            );

            await copyGitText(
                [
                    "Axon Workspace Git Context",
                    `Branch: ${status.branch ?? "unknown"}`,
                    `Changed files: ${status.changes.length}`,
                    "",
                    sections.join("\n\n---\n\n"),
                ].join("\n"),
            );
            markCopied("all");
            onOutput(
                `Copied Git context for ${status.changes.length} changed file${status.changes.length === 1 ? "" : "s"}.`,
                "success",
            );
        } catch (err) {
            console.error("failed to copy git context:", err);
            onOutput("Failed to copy Git context.", "error");
        }
    };

    useEffect(() => {
        if (!open || status) return;
        void refreshStatus();
    }, [open, refreshStatus, status]);

    useEffect(() => {
        if (!open) {
            setPendingConfirmation(null);
            return;
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            if (pendingConfirmation) {
                setPendingConfirmation(null);
                return;
            }
            onClose();
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [onClose, open, pendingConfirmation]);

    useEffect(() => {
        if (
            !folderPath ||
            !selectedChange ||
            selectedChangeIsMedia ||
            selectedChangeIsKnownBinary
        ) {
            setDiff(null);
            setLoadingDiff(false);
            return;
        }

        setLoadingDiff(true);
        loadSourceControlDiff(folderPath, selectedChange)
            .then(setDiff)
            .catch((err) => {
                console.error("failed to load git diff:", err);
                setDiff({
                    path: selectedChange.path,
                    diff: "Failed to load diff.",
                    binary: false,
                });
            })
            .finally(() => setLoadingDiff(false));
    }, [
        folderPath,
        selectedChange,
        selectedChangeIsKnownBinary,
        selectedChangeIsMedia,
    ]);

    if (!open) return null;

    return (
        <div
            className="axon-modal-overlay fixed inset-0 z-50 flex items-center justify-center px-4 py-6"
            onMouseDown={(event) => {
                if (panelRef.current?.contains(event.target as Node)) return;
                onClose();
            }}
        >
            <div
                ref={panelRef}
                className="axon-modal-panel relative flex flex-col overflow-hidden rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] text-[var(--axon-editor-foreground)]"
                style={
                    resize.style ?? {
                        width: "clamp(73.75rem, 82vw, 100rem)",
                        height: "min(900px, calc(100vh - 3rem))",
                        minHeight: "min(700px, calc(100vh - 3rem))",
                    }
                }
            >
                <div className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--axon-panel-border)] bg-[var(--axon-toolbar-background)] px-4">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--axon-editor-foreground)] opacity-65">
                        source control
                    </span>
                    <Tooltip label="Close" side="left">
                        <button
                            onClick={onClose}
                            aria-label="Close source control"
                            className="cursor-pointer text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:text-[var(--axon-editor-foreground)]"
                        >
                            <X size={13} />
                        </button>
                    </Tooltip>
                </div>

                <div
                    className="grid min-h-0 flex-1 overflow-hidden"
                    style={{ gridTemplateColumns: "320px minmax(0, 1fr)" }}
                >
                    <div className="flex min-h-0 flex-col border-r border-[var(--axon-panel-border)]">
                        <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--axon-panel-border)] px-3">
                            <div className="flex min-w-0 items-center gap-2">
                                <GitBranch
                                    size={14}
                                    className="text-[var(--axon-syntax-function)]"
                                />
                                <span className="truncate text-[12px] text-[var(--axon-editor-foreground)]">
                                    {status?.branch ?? "no repository"}
                                </span>
                            </div>
                            <div className="flex items-center gap-1">
                                <Tooltip
                                    label="Show commit graph"
                                    side="bottom"
                                >
                                    <button
                                        onClick={onOpenGraph}
                                        aria-label="Show commit graph"
                                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:text-[var(--axon-syntax-function)] hover:opacity-100"
                                    >
                                        <GitGraphIcon size={13} />
                                    </button>
                                </Tooltip>
                                <Tooltip
                                    label="Stage all changes"
                                    side="bottom"
                                >
                                    <button
                                        onClick={() =>
                                            void runBatchAction(
                                                unstagedChanges,
                                                "stage",
                                            )
                                        }
                                        disabled={
                                            unstagedChanges.length === 0 ||
                                            runningAction === "stage:all"
                                        }
                                        aria-label="Stage all changes"
                                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                                    >
                                        <Plus size={13} />
                                    </button>
                                </Tooltip>
                                <Tooltip
                                    label="Unstage all staged files"
                                    side="bottom"
                                >
                                    <button
                                        onClick={() =>
                                            void runBatchAction(
                                                stagedChanges,
                                                "unstage",
                                            )
                                        }
                                        disabled={
                                            stagedChanges.length === 0 ||
                                            runningAction === "unstage:all"
                                        }
                                        aria-label="Unstage all staged files"
                                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                                    >
                                        <Minus size={13} />
                                    </button>
                                </Tooltip>
                                <Tooltip
                                    label="Copy all Git context"
                                    side="bottom"
                                >
                                    <button
                                        onClick={() => void copyAllDiffs()}
                                        disabled={!status?.changes.length}
                                        aria-label="Copy all Git context"
                                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                                    >
                                        {copiedAction === "all" ? (
                                            <Check size={13} />
                                        ) : (
                                            <Copy size={13} />
                                        )}
                                    </button>
                                </Tooltip>
                                <Tooltip
                                    label="Refresh Git status"
                                    side="bottom"
                                >
                                    <button
                                        onClick={() => void refreshStatus()}
                                        aria-label="Refresh Git status"
                                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                                    >
                                        <RefreshCw size={13} />
                                    </button>
                                </Tooltip>
                            </div>
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-scroll overscroll-contain py-2">
                            <GitWorkflowPanel
                                folderPath={folderPath}
                                onChanged={() => {
                                    void refreshStatus();
                                }}
                                onOutput={onOutput}
                            />

                            {!folderPath && (
                                <div className="px-3 py-2 text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                                    Open a folder to inspect Git changes.
                                </div>
                            )}

                            {folderPath && loadingStatus && (
                                <SourceControlSkeleton />
                            )}

                            {folderPath && status && !status.isRepository && (
                                <div className="px-3 py-2 text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                                    This workspace is not a Git repository.
                                </div>
                            )}

                            {status?.isRepository &&
                                status.changes.length === 0 && (
                                    <div className="px-3 py-2 text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                                        No changed files.
                                    </div>
                                )}

                            {stagedChanges.length > 0 && (
                                <ChangeGroup
                                    title="staged"
                                    side="staged"
                                    changes={stagedChanges}
                                    selectedPath={selectedChange?.path ?? null}
                                    onSelect={setSelectedChange}
                                    onOpenFile={onOpenFile}
                                    onOpenDiff={onOpenDiff}
                                    onRunAction={runAction}
                                    runningAction={runningAction}
                                />
                            )}

                            {unstagedChanges.length > 0 && (
                                <ChangeGroup
                                    title="changes"
                                    side="unstaged"
                                    changes={unstagedChanges}
                                    selectedPath={selectedChange?.path ?? null}
                                    onSelect={setSelectedChange}
                                    onOpenFile={onOpenFile}
                                    onOpenDiff={onOpenDiff}
                                    onRunAction={runAction}
                                    runningAction={runningAction}
                                />
                            )}
                        </div>

                        <div className="shrink-0 border-t border-[var(--axon-panel-border)] p-3">
                            <textarea
                                value={commitMessage}
                                onChange={(event) =>
                                    setCommitMessage(event.target.value)
                                }
                                placeholder="commit message..."
                                rows={4}
                                className="min-h-20 w-full resize-none rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] px-3 py-2 text-[12px] leading-5 text-[var(--axon-editor-foreground)] outline-none transition-colors placeholder:text-[var(--axon-editor-foreground)] placeholder:opacity-30 focus:border-[var(--axon-syntax-function)]"
                            />
                            <div className="mt-2 flex items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() =>
                                        void runBatchAction(
                                            unstagedChanges,
                                            "discard",
                                        )
                                    }
                                    disabled={
                                        unstagedChanges.length === 0 ||
                                        runningAction === "discard:all"
                                    }
                                    className="h-7 cursor-pointer rounded-md px-2 text-[11px] text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-danger-background)] hover:text-[var(--axon-danger-foreground)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                                >
                                    discard all
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void commitStagedChanges()}
                                    disabled={
                                        committing ||
                                        stagedChanges.length === 0 ||
                                        commitMessage.trim().length === 0
                                    }
                                    className="h-7 cursor-pointer rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-panel-overlay-hover)] px-3 text-[11px] text-[var(--axon-syntax-function)] transition-colors hover:border-[var(--axon-syntax-function)] hover:text-[var(--axon-editor-foreground)] disabled:cursor-not-allowed disabled:border-[var(--axon-panel-border)] disabled:bg-transparent disabled:opacity-30"
                                >
                                    {committing
                                        ? "committing..."
                                        : "commit staged"}
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="flex min-w-0 min-h-0 flex-col">
                        <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--axon-panel-border)] px-3">
                            <div className="min-w-0">
                                <div className="truncate text-[12px] font-medium text-[var(--axon-editor-foreground)]">
                                    {selectedChange
                                        ? getFileName(selectedChange.path)
                                        : "No file selected"}
                                </div>
                                <div className="truncate text-[10px] text-[var(--axon-editor-foreground)] opacity-45">
                                    {selectedChange?.path ??
                                        "Select a changed file to preview its diff"}
                                </div>
                            </div>
                            <div className="flex items-center gap-1">
                                <Tooltip
                                    label="Copy selected diff context"
                                    side="bottom"
                                >
                                    <button
                                        onClick={() => void copySelectedDiff()}
                                        disabled={
                                            !selectedChange ||
                                            !diff ||
                                            diff.binary
                                        }
                                        aria-label="Copy selected diff context"
                                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                                    >
                                        {copiedAction === "selected" ? (
                                            <Check size={13} />
                                        ) : (
                                            <Copy size={13} />
                                        )}
                                    </button>
                                </Tooltip>
                                <Tooltip label="Open file" side="bottom">
                                    <button
                                        onClick={() =>
                                            selectedChange &&
                                            onOpenFile(
                                                selectedChange.absolutePath,
                                            )
                                        }
                                        disabled={!selectedChange}
                                        aria-label="Open file"
                                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                                    >
                                        <FileText size={13} />
                                    </button>
                                </Tooltip>
                                <Tooltip
                                    label="Close selected file"
                                    side="bottom"
                                >
                                    <button
                                        onClick={closeActivePreview}
                                        disabled={!selectedChange}
                                        aria-label="Close selected file"
                                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:bg-transparent"
                                    >
                                        <X size={13} />
                                    </button>
                                </Tooltip>
                            </div>
                        </div>

                        <div className="min-h-0 flex-1 overflow-auto overscroll-contain bg-[var(--axon-editor-background)]">
                            {loadingDiff && <DiffSkeleton />}
                            {!loadingDiff && !selectedChange && (
                                <div className="flex h-full items-center justify-center px-4 text-center text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                                    Select a changed file to view diff context.
                                </div>
                            )}
                            {!loadingDiff &&
                                selectedChange &&
                                (selectedChangeIsMedia ? (
                                    selectedChangeIsDeleted ? (
                                        <div className="flex h-full items-center justify-center px-4 text-center text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                                            This media file was deleted, so Axon
                                            cannot preview it from the current
                                            worktree.
                                        </div>
                                    ) : (
                                        <MediaPreview
                                            filePath={
                                                selectedChange.absolutePath
                                            }
                                        />
                                    )
                                ) : selectedChangeIsPdf ? (
                                    selectedChangeIsDeleted ? (
                                        <div className="flex h-full items-center justify-center px-4 text-center text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                                            This PDF was deleted, so Axon cannot
                                            preview it from the current
                                            worktree.
                                        </div>
                                    ) : (
                                        <Suspense
                                            fallback={
                                                <div className="flex h-full items-center justify-center text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                                                    Loading PDF...
                                                </div>
                                            }
                                        >
                                            <PdfPreview
                                                filePath={
                                                    selectedChange.absolutePath
                                                }
                                            />
                                        </Suspense>
                                    )
                                ) : selectedChangeIsKnownBinary ||
                                  diff?.binary ? (
                                    <BinaryFilePreview
                                        filePath={selectedChange.absolutePath}
                                        context="git"
                                        deleted={selectedChangeIsDeleted}
                                    />
                                ) : diff?.diff.trim() ||
                                  diff?.baseContent ||
                                  diff?.currentContent ? (
                                    <GitDiffEditorView
                                        filePath={selectedChange.path}
                                        original={diff?.baseContent ?? ""}
                                        modified={diff?.currentContent ?? ""}
                                        editorSettings={editorSettings}
                                        themeSyntax={themeSyntax}
                                        themeTokens={themeTokens}
                                    />
                                ) : (
                                    <div className="flex h-full items-center justify-center px-4 text-center text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                                        No diff available yet. Save the file
                                        first if the change is only in the
                                        editor buffer.
                                    </div>
                                ))}
                        </div>
                    </div>
                </div>
                {pendingConfirmation && (
                    <GitConfirmationDialog
                        title={pendingConfirmation.title}
                        description={pendingConfirmation.description}
                        confirmLabel={pendingConfirmation.confirmLabel}
                        onCancel={() => setPendingConfirmation(null)}
                        onConfirm={() => {
                            const run = pendingConfirmation.run;
                            setPendingConfirmation(null);
                            run();
                        }}
                    />
                )}
                <PanelResizeHandle {...resize.handleProps} />
            </div>
        </div>
    );
}
