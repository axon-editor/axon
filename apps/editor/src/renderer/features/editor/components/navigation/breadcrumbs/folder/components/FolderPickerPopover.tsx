/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    ChevronLeft,
    ChevronRight,
    LoaderCircle,
    RefreshCw,
    Search,
    X,
} from "lucide-react";
import { useMemo, useState, type MouseEvent } from "react";
import { type FileNode } from "@axon-editor/renderer/shared/lib/backend/api";
import {
    getFileIcon,
    getFolderIcon,
} from "@axon-editor/renderer/features/sidebar/files/lib/icons/fileIcons";
import {
    filterFolderChildren,
    sortFolderChildren,
} from "../model/folderChildren";
import { useFolderChildren } from "../model/useFolderChildren";

interface FolderPickerPopoverProps {
    initialFolder: { name: string; path: string };
    rootPath: string | null;
    left: number;
    onClose: () => void;
    onOpenFile: (path: string) => void;
    onFileContextMenu: (event: MouseEvent, path: string) => void;
}

const fileRowClassName =
    "flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-[12px] text-[var(--axon-editor-foreground)] transition-colors hover:bg-[var(--axon-panel-overlay-hover)]";

export const FolderPickerPopover = ({
    initialFolder,
    rootPath,
    left,
    onClose,
    onOpenFile,
    onFileContextMenu,
}: FolderPickerPopoverProps) => {
    const [stack, setStack] = useState([initialFolder]);
    const [query, setQuery] = useState("");
    const currentFolder = stack[stack.length - 1];
    const { children, loading, error, reload } = useFolderChildren(
        currentFolder.path,
        rootPath,
    );
    const filteredChildren = useMemo(
        () => filterFolderChildren(sortFolderChildren(children), query),
        [children, query],
    );

    const handleOpenFolder = (child: FileNode) => {
        setQuery("");
        setStack((previous) => [
            ...previous,
            { name: child.name, path: child.path },
        ]);
    };

    const handleBack = () => {
        setQuery("");
        setStack((previous) =>
            previous.length > 1 ? previous.slice(0, -1) : previous,
        );
    };

    return (
        <div
            className="axon-popup-surface absolute top-[42px] z-40 w-[440px] max-w-[calc(100%-16px)] overflow-hidden rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] shadow-[0_20px_54px_rgba(0,0,0,0.48)]"
            style={{ left }}
        >
            <div className="border-b border-[var(--axon-panel-border)] px-2 py-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                    {stack.length > 1 && (
                        <button
                            type="button"
                            aria-label="Back to previous folder"
                            title="Back"
                            onClick={handleBack}
                            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-55 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                        >
                            <ChevronLeft size={13} />
                        </button>
                    )}
                    {getFolderIcon(currentFolder.name, true, 14)}
                    <span className="truncate text-[12px] font-medium text-[var(--axon-editor-foreground)]">
                        {currentFolder.name}
                    </span>
                    <button
                        type="button"
                        aria-label="Close folder picker"
                        title="Close"
                        onClick={onClose}
                        className="ml-auto flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-55 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                    >
                        <X size={13} />
                    </button>
                </div>
                <div className="mt-0.5 truncate px-1 text-[10px] text-[var(--axon-editor-foreground)] opacity-40">
                    {currentFolder.path}
                </div>
            </div>
            <div className="flex h-9 items-center gap-2 border-b border-[var(--axon-panel-border)] px-2">
                <Search
                    size={13}
                    className="shrink-0 text-[var(--axon-editor-foreground)] opacity-45"
                />
                <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Filter this folder"
                    autoFocus
                    className="h-7 min-w-0 flex-1 bg-transparent text-[12px] text-[var(--axon-editor-foreground)] outline-none placeholder:text-[var(--axon-editor-foreground)] placeholder:opacity-35"
                />
            </div>
            <div className="max-h-[360px] overflow-y-auto p-1">
                {loading && (
                    <div className="flex items-center gap-2 px-2 py-3 text-[12px] text-[var(--axon-editor-foreground)] opacity-55">
                        <LoaderCircle size={13} className="animate-spin" />
                        Loading...
                    </div>
                )}
                {!loading && error && (
                    <div className="flex items-center justify-between gap-2 px-2 py-3 text-[12px] text-[var(--axon-danger-foreground)]">
                        <span className="min-w-0 truncate">{error}</span>
                        <button
                            type="button"
                            onClick={reload}
                            className="flex shrink-0 cursor-pointer items-center gap-1 rounded border border-[var(--axon-panel-border)] px-2 py-1 text-[11px] text-[var(--axon-editor-foreground)] opacity-75 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                        >
                            <RefreshCw size={11} />
                            Retry
                        </button>
                    </div>
                )}
                {!loading && !error && filteredChildren.length === 0 && (
                    <div className="px-2 py-3 text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                        {query.trim() ? "No matching files or folders" : "Empty folder"}
                    </div>
                )}
                {!loading &&
                    !error &&
                    filteredChildren.map((child) => (
                        <button
                            key={child.path}
                            type="button"
                            title={child.path}
                            onClick={() => {
                                if (child.is_dir) {
                                    handleOpenFolder(child);
                                    return;
                                }
                                onOpenFile(child.path);
                                onClose();
                            }}
                            onContextMenu={
                                child.is_dir
                                    ? undefined
                                    : (event) => {
                                          event.preventDefault();
                                          event.stopPropagation();
                                          onFileContextMenu(event, child.path);
                                      }
                            }
                            className={fileRowClassName}
                        >
                            {child.is_dir
                                ? getFolderIcon(child.name, false, 14)
                                : getFileIcon(child.name, 14)}
                            <span className="min-w-0 flex-1 truncate">
                                {child.name}
                            </span>
                            {child.is_dir && (
                                <ChevronRight
                                    size={12}
                                    className="shrink-0 opacity-35"
                                />
                            )}
                        </button>
                    ))}
            </div>
        </div>
    );
};
