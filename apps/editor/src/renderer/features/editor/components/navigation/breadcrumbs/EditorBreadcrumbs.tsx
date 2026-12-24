/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ChevronRight, History } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type FileSymbol } from "@axon-editor/renderer/features/sidebar/files/lib/icons/fileSymbols";
import BufferSymbolsPopover from "./BufferSymbolsPopover";
import FileTimelinePopover from "../timeline/FileTimelinePopover";
import type { EditorSettings } from "@axon-editor/shared/core/settings";
import type { ExtensionThemeSyntaxStyle } from "@axon-editor/shared/extensions/extensions";
import type { ResolvedThemeTokens } from "@axon-editor/renderer/shared/lib/theme/themeTokens";

interface Props {
    activeSymbol: FileSymbol | undefined;
    breadcrumbSegments: string[];
    filePath: string;
    folderPath: string | null;
    open: boolean;
    symbols: FileSymbol[];
    onSelectSymbol: (symbol: FileSymbol) => void;
    onToggleOpen: () => void;
    onClose: () => void;
    onRestoreContent: (content: string) => void;
    currentContent: string;
    editorSettings: EditorSettings;
    themeSyntax: Record<string, ExtensionThemeSyntaxStyle>;
    themeTokens: ResolvedThemeTokens;
}

export default function EditorBreadcrumbs({
    activeSymbol,
    breadcrumbSegments,
    filePath,
    folderPath,
    open,
    symbols,
    onSelectSymbol,
    onToggleOpen,
    onClose,
    onRestoreContent,
    currentContent,
    editorSettings,
    themeSyntax,
    themeTokens,
}: Props) {
    const breadcrumbRootRef = useRef<HTMLDivElement | null>(null);
    const [timelineOpen, setTimelineOpen] = useState(false);

    useEffect(() => {
        if (!open && !timelineOpen) return;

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
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            onClose();
            setTimelineOpen(false);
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
    }, [onClose, open, timelineOpen]);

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
            {breadcrumbSegments.map((segment, index) => (
                <span
                    key={`${segment}:${index}`}
                    className="flex min-w-0 items-center gap-1"
                >
                    {index > 0 && (
                        <ChevronRight
                            size={12}
                            className="shrink-0 opacity-35"
                        />
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            if (index === breadcrumbSegments.length - 1)
                                onToggleOpen();
                        }}
                        disabled={index !== breadcrumbSegments.length - 1}
                        className={
                            index === breadcrumbSegments.length - 1
                                ? "max-w-[260px] cursor-pointer truncate rounded px-1.5 py-1 text-[var(--axon-editor-foreground)] opacity-75 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                                : "max-w-[180px] truncate px-1.5 py-1 text-left opacity-55"
                        }
                    >
                        {segment}
                    </button>
                </span>
            ))}
            {activeSymbol && (
                <>
                    <ChevronRight size={12} className="shrink-0 opacity-35" />
                    <button
                        type="button"
                        onClick={onToggleOpen}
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
