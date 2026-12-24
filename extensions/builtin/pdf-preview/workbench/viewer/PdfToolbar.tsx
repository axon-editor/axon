/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import {
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    Maximize2,
    RotateCw,
    Search,
    ZoomIn,
    ZoomOut,
} from "lucide-react";
import Tooltip from "@axon-editor/renderer/shared/components/primitives/Tooltip";

interface PdfToolbarProps {
    fileName: string;
    currentPage: number;
    pageCount: number;
    scale: number;
    fitWidth: boolean;
    enabled: boolean;
    searchOpen: boolean;
    onPreviousPage: () => void;
    onNextPage: () => void;
    onPageChange: (page: number) => void;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onFitWidth: () => void;
    onRotate: () => void;
    onToggleSearch: () => void;
    onOpenExternal: () => void;
}

const TOOLBAR_BUTTON_CLASS =
    "flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-55 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:bg-transparent";

const ACTIVE_TOOLBAR_BUTTON_CLASS =
    "bg-[var(--axon-panel-overlay-hover)] opacity-100";

const TOOLBAR_DIVIDER_CLASS = "mx-1 h-4 w-px bg-[var(--axon-panel-border)]";

const PdfToolbar = ({
    fileName,
    currentPage,
    pageCount,
    scale,
    fitWidth,
    enabled,
    searchOpen,
    onPreviousPage,
    onNextPage,
    onPageChange,
    onZoomIn,
    onZoomOut,
    onFitWidth,
    onRotate,
    onToggleSearch,
    onOpenExternal,
}: PdfToolbarProps) => {
    const [pageDraft, setPageDraft] = useState(String(currentPage));

    useEffect(() => {
        setPageDraft(String(currentPage));
    }, [currentPage]);

    const commitPageDraft = () => {
        if (!enabled || pageCount <= 0) {
            setPageDraft(String(currentPage));
            return;
        }
        const parsedPage = Number.parseInt(pageDraft, 10);
        if (!Number.isFinite(parsedPage)) {
            setPageDraft(String(currentPage));
            return;
        }
        const nextPage = Math.min(pageCount, Math.max(1, parsedPage));
        setPageDraft(String(nextPage));
        if (nextPage !== currentPage) onPageChange(nextPage);
    };

    const handlePageDraftChange = (value: string) => {
        setPageDraft(value.replace(/[^0-9]/g, ""));
    };

    const handlePageDraftKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.currentTarget.blur();
            return;
        }
        if (event.key === "Escape") {
            setPageDraft(String(currentPage));
            event.currentTarget.blur();
        }
    };

    return (
        <div className="flex shrink-0 items-center gap-2 border-b border-[var(--axon-panel-border)] bg-[var(--axon-toolbar-background)] px-3 py-1.5">
            <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--axon-editor-foreground)] opacity-55">
                {fileName}
            </span>

            <div className="flex items-center gap-1">
                <Tooltip label="Previous page" side="bottom">
                    <button
                        type="button"
                        onClick={onPreviousPage}
                        disabled={!enabled || currentPage <= 1}
                        aria-label="Previous page"
                        className={TOOLBAR_BUTTON_CLASS}
                    >
                        <ChevronLeft size={14} />
                    </button>
                </Tooltip>
                <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={pageDraft}
                    disabled={!enabled || pageCount <= 0}
                    onChange={(event) =>
                        handlePageDraftChange(event.target.value)
                    }
                    onBlur={commitPageDraft}
                    onKeyDown={handlePageDraftKeyDown}
                    aria-label="Page number"
                    className="h-7 w-10 rounded border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] text-center text-[11px] text-[var(--axon-editor-foreground)] outline-none transition-colors focus:border-[var(--axon-syntax-function)] disabled:cursor-not-allowed disabled:opacity-30"
                />
                <span className="min-w-[3.25rem] text-[11px] text-[var(--axon-editor-foreground)] opacity-45">
                    / {enabled ? pageCount : 0}
                </span>
                <Tooltip label="Next page" side="bottom">
                    <button
                        type="button"
                        onClick={onNextPage}
                        disabled={!enabled || currentPage >= pageCount}
                        aria-label="Next page"
                        className={TOOLBAR_BUTTON_CLASS}
                    >
                        <ChevronRight size={14} />
                    </button>
                </Tooltip>
            </div>

            <div className={TOOLBAR_DIVIDER_CLASS} />

            <div className="flex items-center gap-1">
                <Tooltip label="Zoom out" side="bottom">
                    <button
                        type="button"
                        onClick={onZoomOut}
                        disabled={!enabled}
                        aria-label="Zoom out"
                        className={TOOLBAR_BUTTON_CLASS}
                    >
                        <ZoomOut size={14} />
                    </button>
                </Tooltip>
                <span className="w-10 text-center text-[11px] tabular-nums text-[var(--axon-editor-foreground)] opacity-45">
                    {enabled ? `${Math.round(scale * 100)}%` : "0%"}
                </span>
                <Tooltip label="Zoom in" side="bottom">
                    <button
                        type="button"
                        onClick={onZoomIn}
                        disabled={!enabled}
                        aria-label="Zoom in"
                        className={TOOLBAR_BUTTON_CLASS}
                    >
                        <ZoomIn size={14} />
                    </button>
                </Tooltip>
                <Tooltip label="Fit width" side="bottom">
                    <button
                        type="button"
                        onClick={onFitWidth}
                        disabled={!enabled}
                        aria-label="Fit width"
                        aria-pressed={fitWidth}
                        className={`${TOOLBAR_BUTTON_CLASS} ${
                            fitWidth ? ACTIVE_TOOLBAR_BUTTON_CLASS : ""
                        }`}
                    >
                        <Maximize2 size={14} />
                    </button>
                </Tooltip>
                <Tooltip label="Rotate clockwise" side="bottom">
                    <button
                        type="button"
                        onClick={onRotate}
                        disabled={!enabled}
                        aria-label="Rotate clockwise"
                        className={TOOLBAR_BUTTON_CLASS}
                    >
                        <RotateCw size={14} />
                    </button>
                </Tooltip>
                <Tooltip label="Search PDF" side="bottom">
                    <button
                        type="button"
                        onClick={onToggleSearch}
                        disabled={!enabled}
                        aria-label="Search PDF"
                        aria-pressed={searchOpen}
                        className={`${TOOLBAR_BUTTON_CLASS} ${
                            searchOpen ? ACTIVE_TOOLBAR_BUTTON_CLASS : ""
                        }`}
                    >
                        <Search size={14} />
                    </button>
                </Tooltip>
                <Tooltip label="Open in system viewer" side="bottom">
                    <button
                        type="button"
                        onClick={onOpenExternal}
                        disabled={!enabled}
                        aria-label="Open in system viewer"
                        className={TOOLBAR_BUTTON_CLASS}
                    >
                        <ExternalLink size={14} />
                    </button>
                </Tooltip>
            </div>
        </div>
    );
};

export default PdfToolbar;
