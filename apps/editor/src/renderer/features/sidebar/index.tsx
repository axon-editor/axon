/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Collapsible file explorer sidebar.
// Shows folder children directly without the root node.
// Folder name header is clickable and opens the FolderPicker modal.
// Recent folders persisted in localStorage under axon:recentFolders.
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type DragEvent as ReactDragEvent,
    type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { FolderTree, Plus, ShieldCheck, ShieldAlert } from "lucide-react";
import {
    type FileNode,
    moveEntry,
    getTree,
} from "../../shared/lib/backend/api";
import FileTree, {
    type FileTreeOperation,
    type ImportedExternalEntry,
} from "./files/FileTree";
import ContextMenu from "./files/ContextMenu";
import FolderPicker from "./files/FolderPicker";
import {
    type InlineCreateKind,
    type InlineCreateTarget,
} from "./files/InlineCreateRow";
import GitHistoryView from "@axon-builtin-git/history/GitHistoryView";
import {
    type GitChange,
    type GitCommitDiffResult,
    type GitHistoryCommit,
    type GitHistoryFile,
} from "../../../shared/workspace/git";
import { type FolderPickerIntent } from "../../../shared/core/app";
import SpotifyPanel from "@axon-builtin-spotify/panel/SpotifyPanel";
import PlanningSidebar from "@axon-builtin-planning/sidebar/root/components/PlanningSidebar";
import type {
    SpotifyActions,
    SpotifyState,
} from "@axon-builtin-spotify/lib/useSpotify";
import { clearWorkspaceSession } from "../../shared/lib/workspace/workspaceSession";
import { type WorkspaceRoot } from "../../shared/lib/workspace/workspaceRoots";
import { useTreeRefreshRequest } from "./files/lib/tree/useTreeRefreshRequest";
import { useOpenWorkspaceFolders } from "./files/folderPicker/useOpenWorkspaceFolders";
import { normalizeTreePath } from "./model/treePath";
import { useRevealFolderExpansion } from "./expanded/state/useRevealFolderExpansion";
import { buildGitDecorationMap } from "./model/buildGitDecorationMap";
import {
    addRecentFolder,
    clearRecentFolders,
    removeRecentFolder,
    useRecentFolders,
} from "./files/folderPicker/recentFolders";
export {
    addRecentFolder,
    clearRecentFolders,
    getRecentFolders,
    removeRecentFolder,
} from "./files/folderPicker/recentFolders";

import {
    isWorkspaceTrusted,
    setWorkspaceTrusted,
} from "./trust/workspaceTrust";
export {
    getWorkspaceTrustState,
    setWorkspaceTrusted,
} from "./trust/workspaceTrust";

interface Props {
    tree: FileNode | null;
    folderPath: string | null;
    workspaceRoots?: WorkspaceRoot[];
    activeRootId?: string | null;
    activeFile: string | null;
    onFileSelect: (path: string) => void;
    onOpenFolder: () => void | Promise<void>;
    onFolderChange: (path: string, tree: FileNode) => void | Promise<void>;
    onSwitchWorkspaceRoot?: (path: string) => void | Promise<void>;
    onRefresh: () => void | Promise<void>;
    loading: boolean;
    collapsed: boolean;
    width: number;
    onWidthChange: (width: number) => void;
    onSplitFile: (filePath: string) => void;
    onOpenInTerminal?: (path: string) => void;
    onOpenHtmlPreview?: (filePath: string) => void;
    view: "files" | "history" | "spotify" | "planning";
    planningEnabled: boolean;
    rememberExpandedFolders: boolean;
    revealRequest?: { path: string; nonce: number } | null;
    onOpenGitHistoryFile: (
        commit: GitHistoryCommit,
        file: GitHistoryFile,
        diff: GitCommitDiffResult,
    ) => void;
    onEntryDeleted?: (path: string) => void;
    onEntryMoved?: (oldPath: string, newPath: string) => void;
    onEntryRenamed?: (oldPath: string, newPath: string) => void;
    gitChanges?: GitChange[];
    ignoredPaths?: string[];
    folderPickerIntent: FolderPickerIntent | null;
    onOpenFolderPicker: () => void;
    onCloseFolderPicker: () => void;
    reserveMacTrafficLightSpace: boolean;
    onWorkspaceTrustChanged?: () => void;
    enableSpotify: boolean;
    spotifyState: SpotifyState;
    spotifyActions: SpotifyActions;
    playerOpen: boolean;
    onTogglePlayer: () => void;
}

interface ContextMenuState {
    x: number;
    y: number;
    node: FileNode;
    isRoot?: boolean;
    existingNames: string[];
}

type FileTreeOperationInput =
    | { type: "created"; path: string; isDir: boolean }
    | { type: "deleted"; path: string }
    | { type: "renamed"; oldPath: string; newPath: string }
    | { type: "moved"; oldPath: string; newPath: string };

function buildIgnoredPathSet(ignoredPaths: string[] = []) {
    return new Set(ignoredPaths.map(normalizeTreePath));
}

function findNodeByPath(node: FileNode | null, path: string): FileNode | null {
    if (!node) return null;
    if (node.path === path) return node;

    for (const child of node.children ?? []) {
        const match = findNodeByPath(child, path);
        if (match) return match;
    }

    return null;
}

function getParentPath(path: string) {
    const separator = path.includes("\\") ? "\\" : "/";
    const parts = path.split(/[\\/]/);
    parts.pop();
    return parts.join(separator);
}

function getPathBasename(path: string | null) {
    if (!path) return "open folder";
    return path.split(/[\\/]/).filter(Boolean).pop() ?? "open folder";
}

function hasExternalFileDrag(dataTransfer: DataTransfer) {
    return Array.from(dataTransfer.types).includes("Files");
}

function createFileNodeFromPath(path: string, isDir: boolean): FileNode {
    return {
        name: getPathBasename(path),
        path,
        is_dir: isDir,
        children: isDir ? [] : undefined,
    };
}

function sortFileTreeChildren(children: FileNode[]) {
    return [...children].sort((a, b) => {
        if (a.is_dir !== b.is_dir) return a.is_dir ? -1 : 1;
        return a.name.localeCompare(b.name);
    });
}

function appendCreatedChild(
    tree: FileNode | null,
    createdPath: string,
    isDir: boolean,
) {
    if (!tree) return tree;
    if (
        normalizeTreePath(getParentPath(createdPath)) !==
        normalizeTreePath(tree.path)
    ) {
        return tree;
    }

    const children = tree.children ?? [];
    if (
        children.some(
            (child) =>
                normalizeTreePath(child.path) ===
                normalizeTreePath(createdPath),
        )
    ) {
        return tree;
    }

    return {
        ...tree,
        children: sortFileTreeChildren([
            ...children,
            createFileNodeFromPath(createdPath, isDir),
        ]),
    };
}

function renamePathPrefix(path: string, oldPath: string, newPath: string) {
    const normalizedPath = normalizeTreePath(path);
    const normalizedOldPath = normalizeTreePath(oldPath);
    if (normalizedPath === normalizedOldPath) return newPath;
    if (!normalizedPath.startsWith(`${normalizedOldPath}/`)) return path;
    return `${newPath}${path.slice(oldPath.length)}`;
}

function renameTreePaths(
    node: FileNode,
    oldPath: string,
    newPath: string,
): FileNode {
    const renamedPath = renamePathPrefix(node.path, oldPath, newPath);
    return {
        ...node,
        path: renamedPath,
        name:
            normalizeTreePath(node.path) === normalizeTreePath(oldPath)
                ? getPathBasename(newPath)
                : node.name,
        children: node.children?.map((child) =>
            renameTreePaths(child, oldPath, newPath),
        ),
    };
}

function removeTreePath(
    node: FileNode | null,
    removedPath: string,
): FileNode | null {
    if (!node) return node;
    const normalizedRemovedPath = normalizeTreePath(removedPath);
    if (normalizeTreePath(node.path) === normalizedRemovedPath) return null;

    return {
        ...node,
        children: node.children
            ?.filter((child) => {
                const childPath = normalizeTreePath(child.path);
                return (
                    childPath !== normalizedRemovedPath &&
                    !childPath.startsWith(`${normalizedRemovedPath}/`)
                );
            })
            .map((child) => removeTreePath(child, removedPath))
            .filter((child): child is FileNode => child !== null),
    };
}

function joinTreePath(parentPath: string, name: string) {
    const separator = parentPath.includes("\\") ? "\\" : "/";
    return `${parentPath.replace(/[\\/]+$/, "")}${separator}${name}`;
}

function getSiblingNames(tree: FileNode | null, node: FileNode) {
    if (!tree) return [];
    if (tree.path === node.path) {
        return tree.children?.map((child) => child.name) ?? [];
    }

    const parent = findNodeByPath(tree, getParentPath(node.path));
    return parent?.children?.map((child) => child.name) ?? [];
}

function getChildNamesForPath(tree: FileNode | null, parentPath: string) {
    const parent = findNodeByPath(tree, parentPath);
    return parent?.children?.map((child) => child.name) ?? [];
}

export default function Sidebar({
    tree: treeProp,
    folderPath,
    workspaceRoots = [],
    activeRootId = null,
    activeFile,
    onFileSelect,
    onOpenFolder,
    onFolderChange,
    onSwitchWorkspaceRoot,
    onRefresh,
    loading,
    collapsed,
    width,
    onWidthChange,
    onSplitFile,
    onOpenInTerminal,
    onOpenHtmlPreview,
    view,
    planningEnabled,
    rememberExpandedFolders,
    revealRequest,
    onOpenGitHistoryFile,
    onEntryDeleted,
    onEntryMoved,
    onEntryRenamed,
    gitChanges,
    ignoredPaths: ignoredPathList,
    folderPickerIntent,
    onOpenFolderPicker,
    onCloseFolderPicker,
    reserveMacTrafficLightSpace,
    onWorkspaceTrustChanged,
    enableSpotify,
    playerOpen,
    onTogglePlayer,
    spotifyState,
    spotifyActions,
}: Props) {
    const [tree, setTree] = useState<FileNode | null>(treeProp);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(
        null,
    );
    const [inlineCreate, setInlineCreate] = useState<InlineCreateTarget | null>(
        null,
    );
    const [revealPath, setRevealPath] = useState<string | null>(null);
    const [rootDragOver, setRootDragOver] = useState(false);
    const [treeOperation, setTreeOperation] =
        useState<FileTreeOperation | null>(null);
    const treeRefreshRequest = useTreeRefreshRequest(folderPath);
    const [revokeTrustConfirmOpen, setRevokeTrustConfirmOpen] = useState(false);
    const [, setTrustNonce] = useState(0);
    const resizeStartRef = useRef<{ x: number; width: number } | null>(null);
    // Expanded-folder paths live here instead of inside FileTreeNode so a
    // collapsed parent can keep its descendants' expansion state alive. The old
    // per-node useState(false) meant that collapsing a folder unmounted the whole
    // subtree, so re-opening it always forgot which grandchildren were expanded.
    const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());

    // Remembering which folders stay open is meaningless across workspaces, so
    // I reset the expanded set whenever the workspace root changes. A watcher
    // refresh keeps the same root path and must not lose the current expansion.
    useEffect(() => {
        setExpandedPaths(new Set());
        // track workspace root identity, not refresh identity
    }, [treeProp?.path]);

    useEffect(() => {
        // The app shell owns the authoritative workspace tree because file watcher
        // refreshes arrive there first. The sidebar keeps a local copy only for
        // optimistic file operations such as create, rename, move, and delete. When
        // the watcher refreshes the parent tree, I replace the local copy so
        // external changes, like a new tests/ folder created by another editor,
        // appear without requiring a full Axon restart.
        setTree(treeProp);
    }, [treeProp]);

    useEffect(() => {
        if (!revealRequest?.path) return;
        setRevealPath(revealRequest.path);
    }, [revealRequest]);

    useRevealFolderExpansion({
        activeFile,
        revealPath,
        revealNonce: revealRequest?.nonce,
        rootPath: treeProp?.path ?? tree?.path ?? null,
        setExpandedPaths,
    });

    // Expanding never prunes anything: reveal, drag-hover, and inline-create all
    // funnel through here so they share the same remembered state.
    const handleExpandFolderPath = useCallback((path: string) => {
        setExpandedPaths((prev) => {
            if (prev.has(path)) return prev;
            const next = new Set(prev);
            next.add(path);
            return next;
        });
    }, []);

    const handleToggleFolderPath = useCallback(
        (path: string) => {
            setExpandedPaths((prev) => {
                const next = new Set(prev);
                if (!next.delete(path)) {
                    next.add(path);
                    return next;
                }

                // With remembering disabled the explorer behaves like it did before
                // the state lift: collapsing a folder also collapses every descendant
                // by deleting their paths from the set, so the next reopen starts the
                // subtree from scratch again.
                if (!rememberExpandedFolders) {
                    const prefix = `${normalizeTreePath(path)}/`;
                    for (const expandedPath of next) {
                        if (expandedPath.startsWith(prefix))
                            next.delete(expandedPath);
                    }
                }
                return next;
            });
        },
        [rememberExpandedFolders],
    );

    const gitDecorations = useMemo(
        () => buildGitDecorationMap(gitChanges),
        [gitChanges],
    );
    const ignoredPaths = useMemo(
        () => buildIgnoredPathSet(ignoredPathList),
        [ignoredPathList],
    );
    const trustedWorkspace = isWorkspaceTrusted(folderPath);
    const recentFolders = useRecentFolders(folderPickerIntent !== null);
    const openWorkspaceFolders = useOpenWorkspaceFolders(workspaceRoots);

    const toggleWorkspaceTrust = () => {
        if (!folderPath) return;
        if (trustedWorkspace) {
            setRevokeTrustConfirmOpen(true);
            return;
        }

        setWorkspaceTrusted(folderPath, !trustedWorkspace);
        setTrustNonce((nonce) => nonce + 1);
        onWorkspaceTrustChanged?.();
    };

    const revokeWorkspaceTrust = () => {
        if (!folderPath) return;
        setWorkspaceTrusted(folderPath, false);
        setTrustNonce((nonce) => nonce + 1);
        setRevokeTrustConfirmOpen(false);
        onWorkspaceTrustChanged?.();
    };
    const publishTreeOperation = (operation: FileTreeOperationInput) => {
        setTreeOperation({ ...operation, id: Date.now() });
    };
    const handleContextMenu = (e: React.MouseEvent, node: FileNode) => {
        e.preventDefault();
        e.stopPropagation();
        setContextMenu({
            x: e.clientX,
            y: e.clientY,
            node,
            existingNames: getSiblingNames(tree, node),
        });
    };
    const handleRootContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
        const acceptsNestedRootContext =
            e.currentTarget.dataset.rootContext === "true";
        if (
            !tree ||
            (!acceptsNestedRootContext && e.currentTarget !== e.target)
        ) {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        setContextMenu({
            x: e.clientX,
            y: e.clientY,
            node: tree,
            isRoot: true,
            existingNames: tree.children?.map((child) => child.name) ?? [],
        });
    };

    const openRootContextMenu = (e: React.MouseEvent<HTMLElement>) => {
        if (!tree) return;
        e.preventDefault();
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        setContextMenu({
            x: e.type === "contextmenu" ? e.clientX : rect.left + 8,
            y: e.type === "contextmenu" ? e.clientY : rect.bottom + 4,
            node: tree,
            isRoot: true,
            existingNames: tree.children?.map((child) => child.name) ?? [],
        });
    };
    const handleRootDragOver = (e: ReactDragEvent) => {
        if (!tree) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = hasExternalFileDrag(e.dataTransfer)
            ? "copy"
            : "move";
        setRootDragOver(true);
    };
    const handleRootDrop = (e: ReactDragEvent) => {
        if (!tree) return;
        e.preventDefault();
        e.stopPropagation();
        setRootDragOver(false);
        const externalFiles = Array.from(e.dataTransfer.files);
        if (externalFiles.length > 0) {
            void handleImportExternalEntries(externalFiles, tree.path);
            return;
        }

        const sourcePath = e.dataTransfer.getData("text/plain");
        if (!sourcePath || sourcePath === tree.path) return;
        void handleMove(sourcePath, tree.path);
    };
    const handleImportExternalEntries = async (
        files: File[],
        targetDir: string,
    ): Promise<ImportedExternalEntry[]> => {
        try {
            const importedEntries = await window.axon.importExternalEntries(
                files,
                targetDir,
            );
            const firstImportedEntry = importedEntries[0];
            if (firstImportedEntry) {
                setRevealPath(firstImportedEntry.targetPath);
                setTree((currentTree) =>
                    importedEntries.reduce(
                        (nextTree, entry) =>
                            appendCreatedChild(
                                nextTree,
                                entry.targetPath,
                                entry.isDir,
                            ),
                        currentTree,
                    ),
                );
                for (const entry of importedEntries) {
                    publishTreeOperation({
                        type: "created",
                        path: entry.targetPath,
                        isDir: entry.isDir,
                    });
                }
            }
            await onRefresh();
            if (firstImportedEntry && !firstImportedEntry.isDir) {
                onFileSelect(firstImportedEntry.targetPath);
            }
            return importedEntries;
        } catch (err) {
            console.error("external drop import failed:", err);
            return [];
        }
    };
    const handleResizeStart = (e: ReactPointerEvent<HTMLDivElement>) => {
        e.preventDefault();
        resizeStartRef.current = { x: e.clientX, width };
        e.currentTarget.setPointerCapture(e.pointerId);
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
    };

    const handleResizeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!resizeStartRef.current) return;
        const nextWidth =
            resizeStartRef.current.width + e.clientX - resizeStartRef.current.x;
        onWidthChange(Math.min(360, Math.max(176, nextWidth)));
    };

    const handleResizeEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!resizeStartRef.current) return;
        resizeStartRef.current = null;
        e.currentTarget.releasePointerCapture(e.pointerId);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
    };

    const handleMove = async (sourcePath: string, targetDir: string) => {
        try {
            await moveEntry(sourcePath, targetDir);
            const movedPath = joinTreePath(
                targetDir,
                getPathBasename(sourcePath),
            );
            setTree((currentTree) =>
                currentTree
                    ? renameTreePaths(currentTree, sourcePath, movedPath)
                    : currentTree,
            );
            publishTreeOperation({
                type: "moved",
                oldPath: sourcePath,
                newPath: movedPath,
            });
            onEntryMoved?.(sourcePath, movedPath);
            setRevealPath(movedPath);
            void onRefresh();
        } catch (err) {
            console.error("move failed:", err);
        }
    };

    const beginInlineCreate = async (
        parentPath: string,
        kind: InlineCreateKind,
    ) => {
        if (!tree) return;

        const fallbackNames = getChildNamesForPath(tree, parentPath);
        try {
            // The sidebar tree is intentionally loaded lazily, so a folder can have
            // children in the backend even when this component has not fetched them
            // yet. I refresh the target folder before showing the input so duplicate
            // names can be caught in the UI instead of only failing after the create
            // request reaches axon-core.
            const parentTree = await getTree(parentPath);
            setInlineCreate({
                parentPath,
                kind,
                existingNames:
                    parentTree.children?.map((child) => child.name) ?? [],
            });
        } catch {
            setInlineCreate({
                parentPath,
                kind,
                existingNames: fallbackNames,
            });
        }

        setRevealPath(parentPath);
    };

    const handleInlineCreateCreated = async (path: string, isDir: boolean) => {
        setInlineCreate(null);
        setRevealPath(path);
        setTree((currentTree) => appendCreatedChild(currentTree, path, isDir));
        publishTreeOperation({ type: "created", path, isDir });
        void onRefresh();
        if (!isDir) onFileSelect(path);
    };

    // open a recent folder directly without the native dialog
    const handleSelectRecent = async (path: string) => {
        try {
            const fileTree = await getTree(path);
            addRecentFolder(path);
            await onFolderChange(path, fileTree);
        } catch (err) {
            console.error("failed to open recent folder:", err);
        }
    };

    const handleOpenDroppedWorkspace = async (files: File[]) => {
        try {
            // The no-workspace empty state is a workspace picker surface. I resolve
            // the dropped path through the same tree endpoint used by normal folder
            // selection so files are rejected naturally and only real folders become
            // the active workspace.
            const path = await window.axon.authorizeDroppedWorkspace(files);
            const fileTree = await getTree(path);
            addRecentFolder(path);
            await onFolderChange(path, fileTree);
        } catch (err) {
            console.error("failed to open dropped workspace:", err);
        }
    };

    if (collapsed) return null;

    const effectiveView =
        view === "spotify" && !enableSpotify
            ? "files"
            : view === "planning" && !planningEnabled
              ? "files"
              : view;

    return (
        <>
            <div className="flex h-full">
                <div
                    className="relative flex flex-col overflow-hidden border-r bg-[var(--axon-sidebar-background)] border-[var(--axon-sidebar-border)]"
                    style={{ width }}
                >
                    <div
                        className={`flex h-9 items-center justify-between border-b border-[var(--axon-sidebar-border)] px-3 ${
                            reserveMacTrafficLightSpace ? "pl-20" : "pl-2"
                        }`}
                        style={{ WebkitAppRegion: "drag" } as any}
                    >
                        <button
                            type="button"
                            onClick={onOpenFolderPicker}
                            aria-label="Select folder"
                            className="min-w-0 max-w-[150px] cursor-pointer truncate rounded px-2 py-1 text-left text-[11px] font-medium text-[var(--axon-editor-foreground)] opacity-75 transition-colors hover:bg-[var(--axon-sidebar-hover-background)] hover:opacity-100"
                            style={{ WebkitAppRegion: "no-drag" } as any}
                        >
                            {getPathBasename(folderPath)}
                        </button>
                        {folderPath && (
                            <button
                                type="button"
                                onClick={toggleWorkspaceTrust}
                                aria-label={
                                    trustedWorkspace
                                        ? "Mark workspace untrusted"
                                        : "Trust workspace"
                                }
                                className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded transition-colors ${
                                    trustedWorkspace
                                        ? "text-[var(--axon-git-added)] hover:bg-[var(--axon-sidebar-hover-background)]"
                                        : "text-[var(--axon-warning-foreground)] hover:bg-[var(--axon-sidebar-hover-background)]"
                                }`}
                                style={{ WebkitAppRegion: "no-drag" } as any}
                            >
                                {trustedWorkspace ? (
                                    <ShieldCheck size={13} />
                                ) : (
                                    <ShieldAlert size={13} />
                                )}
                            </button>
                        )}
                    </div>

                    {tree && effectiveView === "files" && (
                        <div
                            onContextMenu={openRootContextMenu}
                            onDragEnter={handleRootDragOver}
                            onDragOver={handleRootDragOver}
                            onDragLeave={() => setRootDragOver(false)}
                            onDrop={handleRootDrop}
                            className={`flex h-8 shrink-0 items-center justify-between border-b border-[var(--axon-sidebar-border)] px-2 transition-colors ${
                                rootDragOver
                                    ? "bg-[var(--axon-sidebar-hover-background)]"
                                    : ""
                            }`}
                        >
                            <button
                                type="button"
                                onClick={openRootContextMenu}
                                title={tree.path}
                                className="group flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded px-1.5 py-1 text-left text-[11px] font-medium text-[var(--axon-editor-foreground)] transition-colors hover:bg-[var(--axon-sidebar-hover-background)]"
                            >
                                <FolderTree
                                    size={12}
                                    className="shrink-0 opacity-45 transition-opacity group-hover:opacity-70"
                                />
                                <span className="truncate opacity-55 transition-opacity group-hover:opacity-80">
                                    workspace root
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={openRootContextMenu}
                                aria-label="New file or folder"
                                className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-40 transition-colors hover:bg-[var(--axon-sidebar-hover-background)] hover:text-[var(--axon-syntax-function)] hover:opacity-100"
                            >
                                <Plus size={12} />
                            </button>
                        </div>
                    )}

                    <div
                        className={`flex-1 ${
                            effectiveView === "history" ||
                            effectiveView === "spotify" ||
                            effectiveView === "planning"
                                ? "overflow-hidden flex flex-col"
                                : "overflow-auto py-1"
                        }`}
                        onContextMenu={
                            effectiveView === "files"
                                ? handleRootContextMenu
                                : undefined
                        }
                        onDragEnter={
                            effectiveView === "files"
                                ? handleRootDragOver
                                : undefined
                        }
                        onDragOver={
                            effectiveView === "files"
                                ? handleRootDragOver
                                : undefined
                        }
                        onDragLeave={
                            effectiveView === "files"
                                ? () => setRootDragOver(false)
                                : undefined
                        }
                        onDrop={
                            effectiveView === "files"
                                ? handleRootDrop
                                : undefined
                        }
                    >
                        {effectiveView === "history" && (
                            <GitHistoryView
                                folderPath={folderPath}
                                onOpenCommitFile={onOpenGitHistoryFile}
                            />
                        )}

                        {effectiveView === "spotify" && (
                            <SpotifyPanel
                                visible={effectiveView === "spotify"}
                                playerOpen={playerOpen}
                                onTogglePlayer={onTogglePlayer}
                                spotifyState={spotifyState}
                                spotifyActions={spotifyActions}
                            />
                        )}

                        {effectiveView === "planning" && (
                            <PlanningSidebar
                                folderPath={folderPath}
                                enabled={planningEnabled}
                                onFileSelect={onFileSelect}
                            />
                        )}

                        {effectiveView === "files" && (
                            <FileTree
                                tree={tree}
                                loading={loading}
                                activeFile={activeFile}
                                revealPath={revealPath}
                                revealNonce={revealRequest?.nonce}
                                expandedPaths={expandedPaths}
                                onToggleFolderPath={handleToggleFolderPath}
                                onExpandFolderPath={handleExpandFolderPath}
                                gitDecorations={gitDecorations}
                                ignoredPaths={ignoredPaths}
                                inlineCreate={inlineCreate}
                                operation={treeOperation}
                                refreshRequest={treeRefreshRequest}
                                onOpenFolderPicker={onOpenFolderPicker}
                                onOpenDroppedWorkspace={
                                    handleOpenDroppedWorkspace
                                }
                                onRootContextMenu={handleRootContextMenu}
                                onFileSelect={onFileSelect}
                                onContextMenu={handleContextMenu}
                                onMove={handleMove}
                                onImportExternalEntries={
                                    handleImportExternalEntries
                                }
                                onInlineCreateCancel={() =>
                                    setInlineCreate(null)
                                }
                                onInlineCreateCreated={
                                    handleInlineCreateCreated
                                }
                            />
                        )}
                    </div>
                    <div
                        onPointerDown={handleResizeStart}
                        onPointerMove={handleResizeMove}
                        onPointerUp={handleResizeEnd}
                        onPointerCancel={handleResizeEnd}
                        className="group absolute bottom-0 right-0 top-0 w-1 cursor-col-resize"
                        aria-hidden="true"
                    >
                        <div className="pointer-events-none absolute inset-y-0 right-0 w-px transition-colors group-hover:bg-[var(--axon-syntax-function)] group-hover:opacity-60" />
                    </div>
                </div>
            </div>

            {contextMenu && (
                <ContextMenu
                    menu={contextMenu}
                    rootPath={tree?.path ?? ""}
                    onClose={() => setContextMenu(null)}
                    existingNames={contextMenu.existingNames}
                    onRefresh={() => undefined}
                    onOpenPath={(path, isDir) => {
                        setRevealPath(path);
                        if (isDir) {
                            void onRefresh();
                            return;
                        }
                        onFileSelect(path);
                    }}
                    onBeginCreate={beginInlineCreate}
                    onEntryDeleted={(path) => {
                        setTree((currentTree) =>
                            removeTreePath(currentTree, path),
                        );
                        publishTreeOperation({ type: "deleted", path });
                        onEntryDeleted?.(path);
                        void onRefresh();
                    }}
                    onEntryRenamed={(oldPath, newPath) => {
                        setTree((currentTree) =>
                            currentTree
                                ? renameTreePaths(currentTree, oldPath, newPath)
                                : currentTree,
                        );
                        publishTreeOperation({
                            type: "renamed",
                            oldPath,
                            newPath,
                        });
                        onEntryRenamed?.(oldPath, newPath);
                        void onRefresh();
                    }}
                    onSplitFile={onSplitFile}
                    onOpenInTerminal={onOpenInTerminal}
                    onOpenHtmlPreview={onOpenHtmlPreview}
                />
            )}

            {folderPickerIntent && (
                <FolderPicker
                    intent={folderPickerIntent}
                    recentFolders={recentFolders}
                    workspaceRoots={workspaceRoots}
                    openWorkspaceFolders={openWorkspaceFolders}
                    activeRootId={activeRootId}
                    onSelect={handleSelectRecent}
                    onSelectWorkspaceRoot={(path) => {
                        void onSwitchWorkspaceRoot?.(path);
                    }}
                    onRemoveRecent={(path) => {
                        removeRecentFolder(path);
                    }}
                    onClearRecent={() => {
                        clearRecentFolders();
                    }}
                    onClearSession={() => {
                        void clearWorkspaceSession().catch((error) => {
                            console.error(
                                "failed to clear workspace session:",
                                error,
                            );
                        });
                        onCloseFolderPicker();
                    }}
                    onOpenNew={async () => {
                        await onOpenFolder();
                        onCloseFolderPicker();
                    }}
                    onClose={onCloseFolderPicker}
                />
            )}

            {revokeTrustConfirmOpen &&
                createPortal(
                    <div className="axon-modal-overlay fixed inset-0 z-[110] flex items-center justify-center px-4">
                        <div className="axon-modal-panel w-full max-w-[clamp(24rem,27vw,30rem)] rounded-xl border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] p-5">
                            <div className="flex items-start gap-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--axon-panel-overlay-hover)] text-[var(--axon-warning-foreground)]">
                                    <ShieldAlert size={17} />
                                </div>
                                <div className="min-w-0">
                                    <div className="text-[14px] font-semibold text-[var(--axon-editor-foreground)]">
                                        Mark workspace untrusted?
                                    </div>
                                    <p className="mt-2 text-[12px] leading-5 text-[var(--axon-editor-foreground)] opacity-65">
                                        Axon will stop project execution
                                        features for{" "}
                                        <span className="font-medium text-[var(--axon-editor-foreground)]">
                                            {getPathBasename(folderPath)}
                                        </span>
                                        , including terminals, tasks, language
                                        servers, HTML preview, and extension
                                        activation.
                                    </p>
                                </div>
                            </div>
                            <div className="mt-5 flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setRevokeTrustConfirmOpen(false)
                                    }
                                    className="h-8 cursor-pointer rounded-md px-3 text-[12px] text-[var(--axon-editor-foreground)] opacity-65 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={revokeWorkspaceTrust}
                                    className="h-8 cursor-pointer rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-panel-overlay-hover)] px-3 text-[12px] text-[var(--axon-warning-foreground)] transition-colors hover:border-[var(--axon-warning-foreground)] hover:text-[var(--axon-editor-foreground)]"
                                >
                                    Mark Untrusted
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body,
                )}
        </>
    );
}
