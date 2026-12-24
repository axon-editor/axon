/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Maximize2, Minimize2 } from "lucide-react";
import type {
    PlanningDocument,
    PlanningDocumentKind,
} from "@axon-editor/shared/planning/planning";
import PlanningCanvas from "../board/PlanningCanvas";
import PlanningDetailDrawer from "../board/PlanningDetailDrawer";
import type { CanvasView } from "../board/tools/model/canvasTools";

interface Props {
    documents: PlanningDocument[];
    folderPath: string;
    selectedId: string | null;
    title: string;
    content: string;
    kind: PlanningDocumentKind;
    draftOpen: boolean;
    saving: boolean;
    onBack?: () => void;
    onOpenAsTab?: () => void;
    onCreate: () => void;
    onSelect: (document: PlanningDocument) => void;
    onTitleChange: (title: string) => void;
    onContentChange: (content: string) => void;
    onKindChange: (kind: PlanningDocumentKind) => void;
    onRequestDelete: () => void;
    onMove: (id: string, x: number, y: number) => void;
    saveError: string | null;
}

export default function PlanningBoard(props: Props) {
    const selectedDocument = props.documents.find(
        (document) => document.id === props.selectedId,
    );
    const [menuOpen, setMenuOpen] = useState(false);
    const [fullscreen, setFullscreen] = useState(false);
    const [detailOpen, setDetailOpen] = useState(false);
    // Fullscreen swaps the board into a body portal, which remounts the canvas.
    // Keeping the view in a ref owned here restores zoom and pan after the
    // switch instead of snapping cards back to 100%.
    const viewCacheRef = useRef<CanvasView | null>(null);

    useEffect(() => {
        // Board coordinates are per workspace, so switch view too when the folder
        // changes rather than carrying the previous board's zoom into the new one.
        viewCacheRef.current = null;
    }, [props.folderPath]);

    // A confirmed delete clears the selection; closing the drawer here avoids
    // keeping an editor mounted for a document that no longer exists. A new
    // draft has no id yet while its first auto-save is pending, so draftOpen
    // keeps the drawer open through that gap instead of closing on creation.
    useEffect(() => {
        if (detailOpen && !props.draftOpen && !props.selectedId) {
            setDetailOpen(false);
        }
    }, [detailOpen, props.draftOpen, props.selectedId]);

    // Esc exits full screen because the overlay covers the whole window,
    // including the pane chrome where Escape is normally handled. While the
    // detail drawer is open it owns Escape, so the two layers never close on
    // one key press no matter which listener was registered first.
    useEffect(() => {
        if (!fullscreen || detailOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            // Only plain Escape exits; the drawer-open guard above already keeps
            // this listener quiet while the drawer owns the key.
            if (event.key === "Escape") setFullscreen(false);
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [fullscreen, detailOpen]);

    // The dropdown closes on any outside click. The toggle stops propagation so
    // opening the menu does not immediately re-close it through this listener.
    useEffect(() => {
        if (!menuOpen) return;
        const close = () => setMenuOpen(false);
        document.addEventListener("click", close);
        return () => document.removeEventListener("click", close);
    }, [menuOpen]);

    const toggleMenu = (event: MouseEvent) => {
        // The document-level close listener would fire on this same click if the
        // event bubbled past the button, so it is stopped before flipping state.
        event.stopPropagation();
        setMenuOpen((open) => !open);
    };

    const toggleFullscreen = () => {
        // Choosing an option always dismisses the dropdown; leaving it open
        // would cover the fullscreen overlay behind it.
        setMenuOpen(false);
        setFullscreen((on) => !on);
    };

    // Opening as a tab while fullscreen would place the new tab behind the
    // overlay, so the overlay comes down in the same action.
    const openAsTab = () => {
        setMenuOpen(false);
        setFullscreen(false);
        props.onOpenAsTab?.();
    };

    // Creating starts an unsaved draft, so the drawer opens with the edit
    // surface ready instead of leaving the new card silent on the canvas.
    const handleCreate = () => {
        props.onCreate();
        // The drawer stays open through the first auto-save because the hook's
        // draftOpen flag keeps the selection-less draft from closing it.
        setDetailOpen(true);
    };

    // Single click only selects and loads the card; the editor opens on
    // double click so browsing cards does not keep covering the canvas.
    const handleOpen = (document: PlanningDocument) => {
        // Selection has to happen before the drawer mounts so it renders the
        // clicked document immediately instead of an empty frame.
        props.onSelect(document);
        setDetailOpen(true);
    };

    const board = (
        <div className="relative flex min-h-0 flex-1 flex-col">
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--axon-sidebar-border)] px-3">
                {props.onBack && (
                    <button
                        type="button"
                        onClick={props.onBack}
                        className="flex items-center gap-1 rounded px-1.5 py-1 text-[10px] opacity-60 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                    >
                        <ArrowLeft size={12} /> Conversations
                    </button>
                )}
                <span className="text-[10px] uppercase tracking-[0.12em] opacity-40">
                    Board
                </span>
                <span className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={handleCreate}
                        className="rounded px-1.5 py-1 text-[10px] opacity-60 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                    >
                        New
                    </button>
                    <div className="relative">
                        <button
                            type="button"
                            onClick={toggleMenu}
                            aria-label="Board options"
                            className="rounded p-1.5 opacity-60 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                        >
                            {fullscreen ? (
                                <Minimize2 size={12} />
                            ) : (
                                <Maximize2 size={12} />
                            )}
                        </button>
                        {menuOpen && (
                            <div
                                className="axon-popup-surface absolute right-0 top-full z-[60] mt-1 min-w-[150px] rounded border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] py-1 shadow-lg"
                                onClick={(event) => event.stopPropagation()}
                            >
                                <button
                                    type="button"
                                    onClick={toggleFullscreen}
                                    className="w-full px-3 py-1.5 text-left text-[10px] opacity-70 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                                >
                                    {fullscreen
                                        ? "Exit full screen"
                                        : "Full screen"}
                                </button>
                                {props.onOpenAsTab && (
                                    <button
                                        type="button"
                                        onClick={openAsTab}
                                        className="w-full px-3 py-1.5 text-left text-[10px] opacity-70 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                                    >
                                        Open as tab
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </span>
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex shrink-0 items-end justify-between px-3 pb-2 pt-3">
                    <div>
                        <h2 className="text-[15px] font-semibold">
                            Workspace board
                        </h2>
                        <p className="mt-1 text-[10px] opacity-45">
                            Write ideas as Markdown, then shape them into a
                            plan.
                        </p>
                    </div>
                    <span className="text-[10px] opacity-35">
                        {props.documents.length} cards
                    </span>
                </div>

                <PlanningCanvas
                    folderPath={props.folderPath}
                    documents={props.documents}
                    selectedId={props.selectedId}
                    viewCache={viewCacheRef}
                    onSelect={props.onSelect}
                    onOpen={handleOpen}
                    onRequestDelete={props.onRequestDelete}
                    onMove={props.onMove}
                />

                {detailOpen && (
                    <PlanningDetailDrawer
                        folderPath={props.folderPath}
                        detailId={selectedDocument?.id ?? "draft"}
                        documentTitle={props.title}
                        content={props.content}
                        kind={props.kind}
                        saving={props.saving}
                        saveError={props.saveError}
                        hasDocument={Boolean(selectedDocument)}
                        onTitleChange={props.onTitleChange}
                        onContentChange={props.onContentChange}
                        onKindChange={props.onKindChange}
                        onRequestDelete={props.onRequestDelete}
                        onClose={() => setDetailOpen(false)}
                    />
                )}
            </div>
        </div>
    );

    // Full screen portals to the body because the sidebar can be collapsed or
    // resized, and any transformed ancestor would trap a fixed overlay inside
    // the sidebar instead of covering the window.
    if (fullscreen) {
        return createPortal(
            <div className="axon-fullscreen-surface fixed inset-0 z-[110] flex flex-col bg-[var(--axon-editor-background)] text-[var(--axon-editor-foreground)]">
                <div className="flex h-10 shrink-0 items-center justify-end border-b border-[var(--axon-sidebar-border)] px-3">
                    <button
                        type="button"
                        onClick={() => setFullscreen(false)}
                        className="flex items-center gap-1 rounded px-2 py-1 text-[10px] opacity-60 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                    >
                        <Minimize2 size={12} /> Exit full screen
                    </button>
                </div>
                {board}
            </div>,
            document.body,
        );
    }

    return board;
}
