/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    useEffect,
    useRef,
    useState,
    type DragEvent,
    type MouseEvent,
    type MutableRefObject,
    type PointerEvent as ReactPointerEvent,
} from "react";
import { FileText, Trash2 } from "lucide-react";
import type {
    PlanningBoardItem,
    PlanningDocument,
} from "@axon-editor/shared/planning/planning";
import PlanningConfirmModal from "../modals/PlanningConfirmModal";
import PlanningContextMenu, {
    type PlanningContextMenuItem,
} from "../contextMenu/PlanningContextMenu";
import PlanningBoardCard from "./PlanningBoardCard";
import CanvasStyleBar from "./tools/components/CanvasStyleBar";
import CanvasToolbar from "./tools/components/CanvasToolbar";
import CanvasZoomControls from "./tools/components/CanvasZoomControls";
import HtmlItemLayer from "./tools/layers/HtmlItemLayer";
import SelectionOverlay from "./tools/layers/SelectionOverlay";
import VectorItemLayer from "./tools/layers/VectorItemLayer";
import { DRAG_THRESHOLD_PX, type CanvasView } from "./tools/model/canvasTools";
import { useCanvasTools } from "./tools/state/useCanvasTools";
import { useCanvasView } from "./tools/view/useCanvasView";

// Canvas-space grid pitch. The visible grid scales and pans with the view by
// driving the container's CSS background from the same transform values.
const GRID_SIZE = 24;
// Slot layout for documents that have never been dragged. Deterministic so
// the sidebar, the tab, and a reloaded session all agree on the positions.
const CARD_WIDTH = 240;
const CARD_GAP = 16;
const SLOT_ROW_HEIGHT = 150;
const SLOT_INSET = 24;
const SLOT_COLUMNS = 3;
// Faint enough that ink and shapes stay the focus; the same color works on
// both light and dark editor backgrounds.
const GRID_COLOR = "rgba(128, 140, 160, 0.3)";
const BOARD_ITEM_LABELS: Record<PlanningBoardItem["kind"], string> = {
    stroke: "stroke",
    shape: "shape",
    text: "text note",
    sticky: "sticky note",
    image: "image",
};

interface Props {
    folderPath: string;
    documents: PlanningDocument[];
    selectedId: string | null;
    // Survives the fullscreen portal switch in PlanningBoard so remounting the
    // canvas does not reset zoom and pan.
    viewCache?: MutableRefObject<CanvasView | null>;
    onSelect: (document: PlanningDocument) => void;
    onOpen: (document: PlanningDocument) => void;
    onRequestDelete: () => void;
    onMove: (id: string, x: number, y: number) => void;
}

type BoardContextMenu =
    | { kind: "document"; document: PlanningDocument; x: number; y: number }
    | { kind: "item"; item: PlanningBoardItem; x: number; y: number };

interface CardDrag {
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
}

function slotPosition(index: number) {
    // Row-major fill keeps visual reading order when several unplaced cards
    // exist at once; integer math avoids drift between sessions.
    return {
        x: SLOT_INSET + (index % SLOT_COLUMNS) * (CARD_WIDTH + CARD_GAP),
        y: SLOT_INSET + Math.floor(index / SLOT_COLUMNS) * SLOT_ROW_HEIGHT,
    };
}

// Unplaced documents fill the deterministic slot grid; once a card has been
// dragged its persisted board coordinates win over the slot forever after.
function cardPosition(document: PlanningDocument, slotIndex: number) {
    if (document.boardX !== null && document.boardY !== null) {
        return { x: document.boardX, y: document.boardY };
    }
    return slotPosition(slotIndex);
}

// Slots are assigned from stable creation order rather than list index. Saving
// a card reorders documents by updatedAt, and using the array index directly
// made every unplaced card hop to a different slot after each edit.
function unplacedSlotIndices(documents: PlanningDocument[]) {
    const unplaced = documents
        .filter(
            (document) => document.boardX === null || document.boardY === null,
        )
        .sort(
            (left, right) =>
                left.createdAt.localeCompare(right.createdAt) ||
                left.id.localeCompare(right.id),
        );
    return new Map(unplaced.map((document, index) => [document.id, index]));
}

export default function PlanningCanvas(props: Props) {
    // Container ref drives screen-to-canvas math for every gesture and hosts
    // the non-passive wheel zoom listener registered by the view hook.
    const containerRef = useRef<HTMLDivElement>(null);
    // Card drag state lives in a ref because pointer move updates it many
    // times per second; only the last position is mirrored into state to paint.
    const dragRef = useRef<CardDrag | null>(null);
    // Window listeners are installed only while a drag is active; they outlive
    // the card wrapper when the pointer leaves its bounds at low zoom.
    const dragListenersRef = useRef<(() => void) | null>(null);
    // A completed card drag ends with a click event; this flag swallows that
    // single click so moving a card does not also select or open it.
    const suppressClickRef = useRef(false);
    const [contextMenu, setContextMenu] = useState<BoardContextMenu | null>(
        null,
    );
    const [pendingItemDelete, setPendingItemDelete] =
        useState<PlanningBoardItem | null>(null);
    const [dragPosition, setDragPosition] = useState<{
        id: string;
        x: number;
        y: number;
    } | null>(null);
    // The view hook owns pan/zoom math plus the non-passive wheel listener;
    // tools receive its screenToCanvas so every gesture shares one transform.
    const canvasView = useCanvasView(containerRef, props.viewCache);
    // Pointer handlers read the live scale so a zoom change during a drag uses
    // the current transform instead of the value captured at pointerdown.
    const viewScaleRef = useRef(canvasView.view.scale);
    viewScaleRef.current = canvasView.view.scale;
    const tools = useCanvasTools({
        folderPath: props.folderPath,
        view: canvasView.view,
        setView: canvasView.setView,
        containerRef,
        screenToCanvas: canvasView.screenToCanvas,
    });

    useEffect(
        () => () => {
            // Unmounting mid-drag must detach the window listeners, or a dead
            // canvas would keep moving the removed card until the pointer lifts.
            dragListenersRef.current?.();
        },
        [],
    );

    // Panning keeps the grab cursor while drawing tools switch to a crosshair;
    // the text tool signals inline editing through the native text cursor.
    // The eraser shares the crosshair so it reads as an active drawing mode.
    const cursorClass = tools.panning
        ? "cursor-grabbing"
        : tools.tool === "select"
          ? "cursor-grab"
          : tools.tool === "text"
            ? "cursor-text"
            : "cursor-crosshair";

    const detachCardDragListeners = () => {
        dragListenersRef.current?.();
        dragListenersRef.current = null;
    };

    const startCardDrag = (
        event: ReactPointerEvent<HTMLDivElement>,
        document: PlanningDocument,
        position: { x: number; y: number },
    ) => {
        // Under drawing tools the card stays out of the way: the press bubbles up
        // so ink and shapes start over cards instead of dragging a card by
        // accident. Only the select tool grabs cards.
        if (tools.tool !== "select" || event.button !== 0) return;
        event.stopPropagation();
        // A previous drag should already have cleaned up on pointerup, but
        // detaching defensively keeps one pointerdown from stacking listeners.
        detachCardDragListeners();
        dragRef.current = {
            id: document.id,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            originX: position.x,
            originY: position.y,
            lastX: position.x,
            lastY: position.y,
            moved: false,
        };
        // Window listeners replace pointer capture so a click still reaches the
        // card button, while movement and release keep tracking after the pointer
        // leaves the card at low zoom.
        const onMove = (moveEvent: PointerEvent) => moveCard(moveEvent);
        const onUp = (upEvent: PointerEvent) => endCardDrag(upEvent.pointerId);
        const onCancel = (cancelEvent: PointerEvent) =>
            cancelCardDrag(cancelEvent.pointerId);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);
        dragListenersRef.current = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onCancel);
        };
    };

    const moveCard = (event: PointerEvent) => {
        const drag = dragRef.current;
        if (!drag || event.pointerId !== drag.pointerId) return;
        const scale = viewScaleRef.current;
        // The delta divides by scale so the card tracks the pointer exactly at
        // any zoom level instead of lagging behind it.
        const deltaX = (event.clientX - drag.startX) / scale;
        const deltaY = (event.clientY - drag.startY) / scale;
        if (Math.hypot(deltaX, deltaY) * scale < DRAG_THRESHOLD_PX) {
            // Below the threshold the press is still a click on the card button;
            // no drag styling or persistence starts until it is crossed.
            return;
        }
        drag.moved = true;
        drag.lastX = drag.originX + deltaX;
        drag.lastY = drag.originY + deltaY;
        setDragPosition({
            id: drag.id,
            x: drag.lastX,
            y: drag.lastY,
        });
    };

    const endCardDrag = (pointerId: number) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== pointerId) return;
        dragRef.current = null;
        detachCardDragListeners();
        if (drag.moved) {
            // A drag ends with a click event on the same element; flagging it keeps
            // that click from reselecting the card the user just moved. The final
            // position comes from the ref, not state, because the pointer-up can
            // land before the last move's state update is committed.
            suppressClickRef.current = true;
            // Clearing on the next task releases the swallow even when the drag ends
            // outside the card and no click event follows to consume it.
            window.setTimeout(() => {
                suppressClickRef.current = false;
            }, 0);
            props.onMove(drag.id, drag.lastX, drag.lastY);
        }
        setDragPosition(null);
    };

    const cancelCardDrag = (pointerId: number) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== pointerId) return;
        // Interrupted drags (pointercancel) reset the visual position without
        // persisting the half-finished move.
        dragRef.current = null;
        detachCardDragListeners();
        setDragPosition(null);
    };

    const captureCardClick = (event: MouseEvent<HTMLDivElement>) => {
        if (!suppressClickRef.current) return;
        // Capture phase stops the click before the card button's own onClick
        // can select or open the card that was just dragged.
        event.stopPropagation();
        suppressClickRef.current = false;
    };

    // Dropping image files onto the board behaves like inserting them from the
    // toolbar, except the first image is centered on the drop point instead of
    // the viewport center. Checking the types list keeps text drags inside
    // input fields from being swallowed by the canvas.
    const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
    };

    const handleDrop = (event: DragEvent<HTMLDivElement>) => {
        const files = Array.from(event.dataTransfer.files).filter((file) =>
            file.type.startsWith("image/"),
        );
        if (!files.length) {
            // Non-image drops (text snippets, links) keep their browser default.
            return;
        }
        // Prevent default only for real image drops so dropping a file onto the
        // window does not navigate the renderer away from the app.
        event.preventDefault();
        const point = canvasView.screenToCanvas(event.clientX, event.clientY);
        void tools.addImages(files, point);
    };

    const handleToolbarImages = (files: File[]) => {
        // No anchor means the batch centers itself in the current viewport.
        void tools.addImages(files);
    };

    const openDocumentMenu = (
        event: MouseEvent<HTMLDivElement>,
        document: PlanningDocument,
    ) => {
        event.preventDefault();
        event.stopPropagation();
        setContextMenu({
            kind: "document",
            document,
            x: event.clientX,
            y: event.clientY,
        });
    };

    const openItemMenu = (
        event: MouseEvent<Element>,
        item: PlanningBoardItem,
    ) => {
        event.preventDefault();
        event.stopPropagation();
        tools.selectItem(item);
        setContextMenu({
            kind: "item",
            item,
            x: event.clientX,
            y: event.clientY,
        });
    };

    const closeContextMenu = () => setContextMenu(null);

    const openMenuDocument = () => {
        if (contextMenu?.kind === "document")
            props.onOpen(contextMenu.document);
    };

    const requestDocumentDelete = () => {
        if (contextMenu?.kind !== "document") return;
        // Selecting here rather than on right-click keeps the open detail drawer
        // on its current card until the user actually chooses Delete, while the
        // shared confirmation modal still deletes through the regular hook path.
        props.onSelect(contextMenu.document);
        props.onRequestDelete();
    };

    const requestItemDelete = () => {
        if (contextMenu?.kind === "item")
            setPendingItemDelete(contextMenu.item);
    };

    const confirmItemDelete = () => {
        if (!pendingItemDelete) return;
        void tools.deleteItem(pendingItemDelete.id);
        setPendingItemDelete(null);
    };

    const cancelItemDelete = () => setPendingItemDelete(null);

    const contextMenuItems: PlanningContextMenuItem[] = !contextMenu
        ? []
        : contextMenu.kind === "document"
          ? [
                {
                    label: "Open",
                    icon: FileText,
                    onSelect: openMenuDocument,
                },
                {
                    label: "Delete",
                    icon: Trash2,
                    destructive: true,
                    separatorBefore: true,
                    onSelect: requestDocumentDelete,
                },
            ]
          : [
                {
                    label: "Delete",
                    icon: Trash2,
                    destructive: true,
                    onSelect: requestItemDelete,
                },
            ];

    const slotIndices = unplacedSlotIndices(props.documents);

    return (
        <div
            ref={containerRef}
            className={`relative min-h-0 flex-1 touch-none select-none overflow-hidden ${cursorClass}`}
            style={{
                // Grid stays in screen space and only its size and offset follow the
                // view transform, which is cheaper than scaling a giant background.
                backgroundImage: `radial-gradient(circle, ${GRID_COLOR} 1px, transparent 1px)`,
                backgroundSize: `${GRID_SIZE * canvasView.view.scale}px ${GRID_SIZE * canvasView.view.scale}px`,
                backgroundPosition: `${canvasView.view.x}px ${canvasView.view.y}px`,
            }}
            onPointerDown={tools.backgroundDown}
            onPointerMove={tools.backgroundMove}
            onPointerUp={tools.backgroundUp}
            onPointerCancel={tools.backgroundCancel}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
        >
            {!props.documents.length &&
                !tools.items.length &&
                !tools.editor && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-[10px] opacity-35">
                        Draw, write notes, or drop images onto the board.
                    </div>
                )}
            <div
                className="absolute left-0 top-0 origin-top-left"
                style={{
                    transform: `translate(${canvasView.view.x}px, ${canvasView.view.y}px) scale(${canvasView.view.scale})`,
                }}
            >
                {props.documents.map((document) => {
                    // The card being dragged uses live pointer position; all others use
                    // their persisted coordinates or their deterministic slot.
                    const position =
                        dragPosition?.id === document.id
                            ? { x: dragPosition.x, y: dragPosition.y }
                            : cardPosition(
                                  document,
                                  slotIndices.get(document.id) ?? 0,
                              );
                    return (
                        <div
                            key={document.id}
                            className="absolute"
                            style={{
                                left: position.x,
                                top: position.y,
                                width: CARD_WIDTH,
                            }}
                            onPointerDown={(event) =>
                                startCardDrag(event, document, position)
                            }
                            onClickCapture={captureCardClick}
                            onContextMenu={(event) =>
                                openDocumentMenu(event, document)
                            }
                        >
                            <PlanningBoardCard
                                document={document}
                                selected={document.id === props.selectedId}
                                onSelect={props.onSelect}
                                onOpen={props.onOpen}
                            />
                        </div>
                    );
                })}
            </div>
            <VectorItemLayer
                items={tools.items}
                liveStroke={tools.liveStroke}
                previewShape={tools.previewShape}
                style={tools.style}
                view={canvasView.view}
                tool={tools.tool}
                onItemDown={tools.itemDown}
                onItemMove={tools.itemMove}
                onItemUp={tools.itemUp}
                onItemContextMenu={openItemMenu}
            />
            <HtmlItemLayer
                items={tools.items}
                editor={tools.editor}
                view={canvasView.view}
                tool={tools.tool}
                onItemDown={tools.itemDown}
                onItemMove={tools.itemMove}
                onItemUp={tools.itemUp}
                onItemDoubleClick={tools.onItemDoubleClick}
                onItemContextMenu={openItemMenu}
                onEditorTextChange={tools.onEditorTextChange}
                onEditorCommit={tools.onEditorCommit}
                onEditorCancel={tools.onEditorCancel}
            />
            <SelectionOverlay
                item={tools.selectedItem}
                tool={tools.tool}
                view={canvasView.view}
                editing={Boolean(tools.editor)}
                onHandleDown={tools.handleDown}
                onHandleMove={tools.handleMove}
                onHandleUp={tools.handleUp}
            />
            <CanvasToolbar
                tool={tools.tool}
                canUndo={tools.canUndo}
                canRedo={tools.canRedo}
                onChange={tools.setTool}
                onUndo={tools.undo}
                onRedo={tools.redo}
                onAddImages={handleToolbarImages}
            />
            <CanvasStyleBar {...tools.styleBar} />
            <CanvasZoomControls
                scale={canvasView.view.scale}
                onZoomIn={canvasView.zoomIn}
                onZoomOut={canvasView.zoomOut}
                onReset={canvasView.resetView}
            />
            {contextMenu && (
                <PlanningContextMenu
                    x={contextMenu.x}
                    y={contextMenu.y}
                    items={contextMenuItems}
                    onClose={closeContextMenu}
                />
            )}
            {pendingItemDelete && (
                <PlanningConfirmModal
                    heading="Delete board item?"
                    description={`This ${BOARD_ITEM_LABELS[pendingItemDelete.kind]} will be permanently removed from this board.`}
                    confirmLabel="Delete item"
                    onCancel={cancelItemDelete}
                    onConfirm={confirmItemDelete}
                />
            )}
        </div>
    );
}
