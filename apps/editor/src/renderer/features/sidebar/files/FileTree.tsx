/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useState } from "react";
import { type FileNode } from "../../../shared/lib/backend/api";
import { publicAsset } from "../../../shared/lib/assets/assets";
import { type GitTreeDecoration } from "../model/gitTreeDecoration";
import FileTreeNode from "./FileTreeNode";
import FileTreeLoading from "./FileTreeLoading";
import InlineCreateRow, { type InlineCreateTarget } from "./InlineCreateRow";
import { type FolderChangeEvent } from "../../../../shared/workspace/fs";

export interface ImportedExternalEntry {
    sourcePath: string;
    targetPath: string;
    isDir: boolean;
}

export type FileTreeOperation =
    | { id: number; type: "created"; path: string; isDir: boolean }
    | { id: number; type: "deleted"; path: string }
    | { id: number; type: "renamed"; oldPath: string; newPath: string }
    | { id: number; type: "moved"; oldPath: string; newPath: string };

interface FileTreeProps {
    tree: FileNode | null;
    loading: boolean;
    activeFile: string | null;
    revealPath: string | null;
    revealNonce?: number;
    expandedPaths: Set<string>;
    onToggleFolderPath: (path: string) => void;
    onExpandFolderPath: (path: string) => void;
    gitDecorations: Map<string, GitTreeDecoration>;
    ignoredPaths: Set<string>;
    inlineCreate: InlineCreateTarget | null;
    operation: FileTreeOperation | null;
    refreshRequest: (FolderChangeEvent & { id: number }) | null;
    onOpenFolderPicker: () => void;
    onOpenDroppedWorkspace: (files: File[]) => void | Promise<void>;
    onRootContextMenu: (event: React.MouseEvent<HTMLDivElement>) => void;
    onFileSelect: (path: string) => void;
    onContextMenu: (event: React.MouseEvent, node: FileNode) => void;
    onMove: (sourcePath: string, targetDirPath: string) => void;
    onImportExternalEntries: (
        files: File[],
        targetDirPath: string,
    ) => Promise<ImportedExternalEntry[]>;
    onInlineCreateCancel: () => void;
    onInlineCreateCreated: (
        path: string,
        isDir: boolean,
    ) => void | Promise<void>;
}

function hasExternalFileDrag(dataTransfer: DataTransfer) {
    return Array.from(dataTransfer.types).includes("Files");
}

export default function FileTree({
    tree,
    loading,
    activeFile,
    revealPath,
    revealNonce,
    expandedPaths,
    onToggleFolderPath,
    onExpandFolderPath,
    gitDecorations,
    ignoredPaths,
    inlineCreate,
    operation,
    refreshRequest,
    onOpenFolderPicker,
    onOpenDroppedWorkspace,
    onRootContextMenu,
    onFileSelect,
    onContextMenu,
    onMove,
    onImportExternalEntries,
    onInlineCreateCancel,
    onInlineCreateCreated,
}: FileTreeProps) {
    const [emptyDragOver, setEmptyDragOver] = useState(false);
    const showEmptySidebar =
        !loading &&
        (!tree || ((tree.children?.length ?? 0) === 0 && !inlineCreate));

    const handleEmptyDragOver = (event: React.DragEvent) => {
        if (!hasExternalFileDrag(event.dataTransfer)) return;

        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
        setEmptyDragOver(true);
    };

    const handleEmptyDrop = (event: React.DragEvent) => {
        event.preventDefault();
        event.stopPropagation();

        const externalFiles = Array.from(event.dataTransfer.files);
        if (externalFiles.length === 0) {
            setEmptyDragOver(false);
            return;
        }

        setEmptyDragOver(false);

        if (!tree) {
            void onOpenDroppedWorkspace(externalFiles);
            return;
        }

        // An empty workspace still has a real root directory, so dropping onto the
        // empty state should import into that root instead of forcing the user to
        // find a folder row that does not exist yet.
        void onImportExternalEntries(externalFiles, tree.path);
    };

    if (loading) {
        return <FileTreeLoading />;
    }

    if (showEmptySidebar) {
        return (
            <div
                data-root-context={tree ? "true" : undefined}
                onContextMenu={tree ? onRootContextMenu : undefined}
                onDragEnter={handleEmptyDragOver}
                onDragOver={handleEmptyDragOver}
                onDragLeave={() => setEmptyDragOver(false)}
                onDrop={handleEmptyDrop}
                className={`flex h-full flex-col items-center justify-center px-4 text-center transition-colors ${
                    emptyDragOver
                        ? "bg-[var(--axon-sidebar-hover-background)]"
                        : ""
                }`}
            >
                <img
                    src={publicAsset("axon.png")}
                    alt="Axon"
                    className="mb-3 h-12 w-12 opacity-25"
                    draggable={false}
                />
                <div className="text-[12px] font-medium text-[var(--axon-editor-foreground)]">
                    {tree ? "empty workspace" : "no folder open"}
                </div>
                <div className="mt-1 max-w-[160px] text-[11px] leading-4 text-[var(--axon-editor-foreground)] opacity-45">
                    {tree
                        ? "drop files here or create something new."
                        : "drop a folder here or use the folder button above."}
                </div>
                {!tree && (
                    <button
                        type="button"
                        onClick={onOpenFolderPicker}
                        className="mt-4 flex h-7 cursor-pointer items-center rounded border border-[var(--axon-sidebar-border)] px-3 text-[11px] text-[var(--axon-editor-foreground)] opacity-65 transition-colors hover:bg-[var(--axon-sidebar-hover-background)] hover:opacity-100"
                    >
                        open folder
                    </button>
                )}
            </div>
        );
    }

    if (!tree) return null;

    return (
        <div className="min-w-max pb-1">
            {inlineCreate?.parentPath === tree.path && (
                <InlineCreateRow
                    target={inlineCreate}
                    depth={0}
                    onCancel={onInlineCreateCancel}
                    onCreated={onInlineCreateCreated}
                />
            )}

            {tree.children?.map((child) => (
                <FileTreeNode
                    key={child.path}
                    node={child}
                    activeFile={activeFile}
                    onFileSelect={onFileSelect}
                    onContextMenu={onContextMenu}
                    onMove={onMove}
                    onImportExternalEntries={onImportExternalEntries}
                    revealPath={revealPath}
                    revealNonce={revealNonce}
                    expandedPaths={expandedPaths}
                    onToggleFolderPath={onToggleFolderPath}
                    onExpandFolderPath={onExpandFolderPath}
                    gitDecorations={gitDecorations}
                    ignoredPaths={ignoredPaths}
                    inlineCreate={inlineCreate}
                    operation={operation}
                    refreshRequest={refreshRequest}
                    onInlineCreateCancel={onInlineCreateCancel}
                    onInlineCreateCreated={onInlineCreateCreated}
                />
            ))}
        </div>
    );
}
