/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ChevronRight, History } from "lucide-react";
import {
    useEffect,
    useRef,
    useState,
    type MouseEvent as ReactMouseEvent,
} from "react";
import { type FileSymbol } from "@axon-editor/renderer/features/sidebar/files/lib/icons/fileSymbols";
import BufferSymbolsPopover from "./BufferSymbolsPopover";
import { FileContextMenu } from "./context/components/FileContextMenu";
import { FolderPickerPopover } from "./folder/components/FolderPickerPopover";
import { BreadcrumbPathStrip } from "./path/components/BreadcrumbPathStrip";
import { type BreadcrumbPathItem } from "./path/model/breadcrumbPath";
import FileTimelinePopover from "../timeline/FileTimelinePopover";
import type { EditorSettings } from "@axon-editor/shared/core/settings";
import type { ExtensionThemeSyntaxStyle } from "@axon-editor/shared/extensions/extensions";
import type { ResolvedThemeTokens } from "@axon-editor/renderer/shared/lib/theme/themeTokens";

interface Props {
    activeSymbol: FileSymbol | undefined;
    breadcrumbItems: BreadcrumbPathItem[];
    breadcrumbSegments: string[];
    filePath: string;
    folderPath: string | null;
    open: boolean;
    symbols: FileSymbol[];
    onSelectSymbol: (symbol: FileSymbol) => void;
    onToggleOpen: () => void;
    onClose: () => void;
    onRestoreContent: (content: string) => void;
    onOpenFile?: (path: string) => void;
    onSplitFile?: (
        direction: "right" | "down",
        filePath: string,
    ) => void;
    onRevealInSidebar?: (path: string) => void;
    currentContent: string;
    editorSettings: EditorSettings;
    themeSyntax: Record<string, ExtensionThemeSyntaxStyle>;
    themeTokens: ResolvedThemeTokens;
}

export default function EditorBreadcrumbs({
    activeSymbol,
    breadcrumbItems,
    breadcrumbSegments,
    filePath,
    folderPath,
    open,
    symbols,
    onSelectSymbol,
    onToggleOpen,
    onClose,
    onRestoreContent,
    onOpenFile,
    onSplitFile,
    onRevealInSidebar,
    currentContent,
    editorSettings,
    themeSyntax,
    themeTokens,
}: Props) {
    const breadcrumbRootRef = useRef<HTMLDivElement | null>(null);
    const [timelineOpen, setTimelineOpen] = useState(false);
    const [folderPicker, setFolderPicker] = useState<{
        name: string;
        path: string;
        left: number;
    } | null>(null);
    const [fileMenu, setFileMenu] = useState<{
        x: number;
        y: number;
        path: string;
    } | null>(null);

    useEffect(() => {
        if (!open && !timelineOpen && !folderPicker) return;

        // The symbol browser is visually attached to the breadcrumb bar, but it is
        // still an overlay over the editor. Listening at the document boundary lets
        // any click outside that complete surface dismiss it, including clicks on a
        // Monaco line, another pane, or the sidebar. Escape is handled here as well
        // because keyboard focus may remain in Monaco instead of inside the popup.
        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target;
            if (
                target instanceof Element &&
                target.closest("[data-axon-history-modal='true']")
            ) {
                return;
            }
            if (
                target instanceof Node &&
                breadcrumbRootRef.current?.contains(target)
            ) {
                return;
            }
            onClose();
            setTimelineOpen(false);
            setFolderPicker(null);
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            onClose();
            setTimelineOpen(false);
            setFolderPicker(null);
            setFileMenu(null);
        };

        document.addEventListener("pointerdown", handlePointerDown, true);
        document.addEventListener("keydown", handleKeyDown, true);
        return () => {
            document.removeEventListener(
                "pointerdown",
                handlePointerDown,
                true,
            );
            document.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [folderPicker, onClose, open, timelineOpen]);

    return (
        <div
            ref={breadcrumbRootRef}
            // The bar must not form its own stacking context. Monaco's LSP hover
            // floats above the editor and can extend into the breadcrumb row when a
            // hovered line is near the top, so the bar has to stay below those
            // overflow widgets. The symbol popover keeps its own z-index and then
            // participates in the outer stacking context instead of being capped by
            // the bar, so it still covers the hover.
            className="relative z-auto flex h-11 min-w-0 shrink-0 items-center gap-1 border-b border-[var(--axon-panel-border)] bg-[var(--axon-toolbar-background)] px-3 text-[12px] text-[var(--axon-editor-foreground)]"
            onKeyDown={(event) => {
                if (event.key === "Escape") onClose();
            }}
        >
            <BreadcrumbPathStrip
                items={breadcrumbItems}
                filePath={filePath}
                onSelectFolder={(item, event) => {
                    const rootRect =
                        breadcrumbRootRef.current?.getBoundingClientRect();
                    const buttonRect =
                        event.currentTarget.getBoundingClientRect();
                    const rootWidth = rootRect?.width ?? 0;
                    const maxLeft = Math.max(8, rootWidth - 448);
                    const left = rootRect
                        ? Math.min(
                              Math.max(8, buttonRect.left - rootRect.left),
                              maxLeft,
                          )
                        : 8;
                    onClose();
                    setTimelineOpen(false);
                    setFolderPicker({
                        name: item.name,
                        path: item.path,
                        left,
                    });
                }}
                onOpenFile={() => {
                    setFolderPicker(null);
                    onToggleOpen();
                }}
                onFileContextMenu={(event, path) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setFileMenu({
                        x: event.clientX,
                        y: event.clientY,
                        path,
                    });
                }}
            />
            {activeSymbol && (
                <>
                    <ChevronRight size={12} className="shrink-0 opacity-35" />
                    <button
                        type="button"
                        onClick={() => {
                            setFolderPicker(null);
                            onToggleOpen();
                        }}
                        className="min-w-0 cursor-pointer truncate rounded px-1.5 py-1 text-left text-[var(--axon-syntax-function)] transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:text-[var(--axon-editor-foreground)]"
                    >
                        {activeSymbol.name}
                    </button>
                    <span className="shrink-0 rounded bg-[var(--axon-panel-overlay-hover)] px-1.5 py-0.5 text-[10px] text-[var(--axon-editor-foreground)] opacity-55">
                        {activeSymbol.kind}
                    </span>
                </>
            )}
            {open && (
                <BufferSymbolsPopover
                    activeSymbolId={activeSymbol?.id}
                    breadcrumbSegments={breadcrumbSegments}
                    filePath={filePath}
                    symbols={symbols}
                    onSelect={onSelectSymbol}
                />
            )}
            {folderPicker && (
                <FolderPickerPopover
                    key={folderPicker.path}
                    initialFolder={{
                        name: folderPicker.name,
                        path: folderPicker.path,
                    }}
                    rootPath={folderPath}
                    left={folderPicker.left}
                    onClose={() => setFolderPicker(null)}
                    onOpenFile={(path) => {
                        onOpenFile?.(path);
                        setFolderPicker(null);
                    }}
                    onFileContextMenu={(
                        event: ReactMouseEvent,
                        path: string,
                    ) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setFileMenu({
                            x: event.clientX,
                            y: event.clientY,
                            path,
                        });
                    }}
                />
            )}
            {fileMenu && (
                <FileContextMenu
                    menu={fileMenu}
                    onClose={() => setFileMenu(null)}
                    onOpen={(path) => {
                        setFolderPicker(null);
                        onOpenFile?.(path);
                    }}
                    onSplitRight={(path) => {
                        setFolderPicker(null);
                        onSplitFile?.("right", path);
                    }}
                    onSplitDown={(path) => {
                        setFolderPicker(null);
                        onSplitFile?.("down", path);
                    }}
                    onRevealInSidebar={(path) => {
                        setFolderPicker(null);
                        onRevealInSidebar?.(path);
                    }}
                />
            )}
            {folderPath && (
                <button
                    type="button"
                    aria-label="Show file timeline"
                    title="Show file timeline"
                    onClick={() => setTimelineOpen((current) => !current)}
                    className="ml-auto flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                >
                    <History size={13} />
                </button>
            )}
            {timelineOpen && folderPath && (
                <FileTimelinePopover
                    filePath={filePath}
                    folderPath={folderPath}
                    onRestoreContent={onRestoreContent}
                    currentContent={currentContent}
                    editorSettings={editorSettings}
                    themeSyntax={themeSyntax}
                    themeTokens={themeTokens}
                />
            )}
        </div>
    );
}
