/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    useEffect,
    useRef,
    useState,
    type Dispatch,
    type PointerEvent as ReactPointerEvent,
    type SetStateAction,
} from "react";
import type {
    PlanningBoardItem,
    PlanningBoardItemPayload,
    SavePlanningBoardItemInput,
} from "@axon-editor/shared/planning/planning";
import {
    DRAG_THRESHOLD_PX,
    type CanvasTool,
    type CanvasView,
} from "../model/canvasTools";
import { toSaveInput, translatePayload } from "../geometry/itemGeometry";
import { resizePayload, type ResizeHandle } from "../geometry/itemResize";
import type { CanvasPoint } from "./useCanvasDraft";

interface UseItemGesturesOptions {
    tool: CanvasTool;
    view: CanvasView;
    screenToCanvas: (clientX: number, clientY: number) => CanvasPoint;
    selectedItem: PlanningBoardItem | null;
    setSelectedId: Dispatch<SetStateAction<string | null>>;
    saveItem: (input: SavePlanningBoardItemInput) => Promise<void> | void;
    deleteItem: (id: string) => Promise<void> | void;
}

interface DragGesture {
    type: "drag";
    item: PlanningBoardItem;
    startX: number;
    startY: number;
    lastPayload: PlanningBoardItemPayload;
    moved: boolean;
}

interface ResizeGesture {
    type: "resize";
    item: PlanningBoardItem;
    handle: ResizeHandle;
    startX: number;
    startY: number;
    lastPayload: PlanningBoardItemPayload;
    moved: boolean;
}

type ItemGesture = DragGesture | ResizeGesture;

// Pointer interactions on existing items: selecting, moving, resizing
// through the selection handles, and sweeping the eraser across geometry.
// Preview state lives here while a gesture is in flight and is committed
// through saveItem only on pointer up.
export function useItemGestures(options: UseItemGesturesOptions) {
    const {
        tool,
        view,
        screenToCanvas,
        selectedItem,
        setSelectedId,
        saveItem,
        deleteItem,
    } = options;
    const [previewItem, setPreviewItem] = useState<{
        id: string;
        payload: PlanningBoardItemPayload;
    } | null>(null);
    // Refs keep the in-flight gesture and eraser window listeners reachable
    // from move/up handlers without resubscribing React listeners each render.
    const gestureRef = useRef<ItemGesture | null>(null);
    const eraseCleanupRef = useRef<(() => void) | null>(null);

    useEffect(
        () => () => {
            // Unmounting mid-sweep (for example closing the board tab) must remove
            // the window listeners, or they would keep erasing on a dead canvas.
            eraseCleanupRef.current?.();
        },
        [],
    );

    const eraseItem = (id: string) => {
        // Clear selection first if the eraser removes the selected item, so the
        // overlay never points at a row that is about to disappear.
        setSelectedId((current) => (current === id ? null : current));
        void deleteItem(id);
    };

    // The eraser removes whatever it touches while the button stays down, so
    // dragging across several strokes clears them in one pass. elementFromPoint
    // is used instead of pointer capture because the hit targets unmount as
    // soon as they are erased.
    const beginEraseSweep = (firstId: string) => {
        // A previous sweep should already have cleaned up on pointerup, but
        // cancelling defensively keeps one pointerdown from stacking listeners.
        eraseCleanupRef.current?.();
        const erased = new Set<string>([firstId]);
        eraseItem(firstId);
        const onMove = (moveEvent: PointerEvent) => {
            const target = document.elementFromPoint(
                moveEvent.clientX,
                moveEvent.clientY,
            );
            // Layers bubble item presses through data-board-item-id wrappers, so
            // the closest holder identifies which stroke, shape, or note is under
            // the eraser without per-kilobyte hit testing.
            const holder = target?.closest(
                "[data-board-item-id]",
            ) as HTMLElement | null;
            const id = holder?.dataset.boardItemId;
            // The set prevents repeated delete calls while the pointer stays over
            // the area where an item was just removed.
            if (!id || erased.has(id)) return;
            erased.add(id);
            eraseItem(id);
        };
        const finish = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", finish);
            window.removeEventListener("pointercancel", finish);
            eraseCleanupRef.current = null;
        };
        eraseCleanupRef.current = finish;
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", finish);
        window.addEventListener("pointercancel", finish);
    };

    const itemDown = (
        event: ReactPointerEvent<Element>,
        item: PlanningBoardItem,
    ) => {
        // Right-click opens the context menu; only primary presses select, drag,
        // or erase so a secondary click never destroys geometry by accident.
        if (event.button !== 0) return;
        if (tool === "eraser") {
            // Stop propagation so the background pan handler does not also start
            // a pan under the same press.
            event.stopPropagation();
            beginEraseSweep(item.id);
            return;
        }
        // Draw tools let presses bubble to the canvas so ink can start over an
        // existing item; only select grabs items and selects them.
        if (tool !== "select") return;
        event.stopPropagation();
        setSelectedId(item.id);
        const point = screenToCanvas(event.clientX, event.clientY);
        gestureRef.current = {
            type: "drag",
            item,
            startX: point.x,
            startY: point.y,
            lastPayload: item.payload,
            moved: false,
        };
        // Pointer capture is deferred until the drag threshold is crossed so
        // click and double-click still reach text and sticky elements.
    };

    const itemMove = (event: ReactPointerEvent<Element>) => {
        const gesture = gestureRef.current;
        if (!gesture || gesture.type !== "drag") return;
        const point = screenToCanvas(event.clientX, event.clientY);
        const dx = point.x - gesture.startX;
        const dy = point.y - gesture.startY;
        // Canvas delta is scaled back to screen pixels for the threshold so the
        // drag starts after the same physical movement at any zoom level.
        if (
            !gesture.moved &&
            Math.hypot(dx, dy) * view.scale < DRAG_THRESHOLD_PX
        ) {
            return;
        }
        if (!gesture.moved) {
            gesture.moved = true;
            try {
                // Capturing only after movement keeps clicks aimed at the item; once
                // dragging, capture keeps the move stream alive outside the element.
                event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
                // Capture can fail if the pointer already released; dragging still
                // works while the pointer stays over the item.
            }
        }
        const payload = translatePayload(gesture.item, dx, dy);
        gesture.lastPayload = payload;
        setPreviewItem({ id: gesture.item.id, payload });
    };

    const itemUp = () => {
        const gesture = gestureRef.current;
        if (!gesture || gesture.type !== "drag") return;
        gestureRef.current = null;
        setPreviewItem(null);
        if (gesture.moved) {
            // Preview is cleared before the optimistic save so the item does not
            // flicker between preview and stored payload; ref holds the final
            // coordinates because pointerup can land before React commits state.
            void saveItem(toSaveInput(gesture.item, gesture.lastPayload));
        }
    };

    const handleDown = (
        event: ReactPointerEvent<Element>,
        handle: ResizeHandle,
    ) => {
        if (!selectedItem || tool !== "select") return;
        // Stop propagation so pressing a handle does not also start a drag on
        // the item underneath or select something else.
        event.stopPropagation();
        const point = screenToCanvas(event.clientX, event.clientY);
        gestureRef.current = {
            type: "resize",
            item: selectedItem,
            handle,
            startX: point.x,
            startY: point.y,
            lastPayload: selectedItem.payload,
            moved: false,
        };
        // Handles are small targets; capturing immediately keeps the resize
        // tracking even when the pointer leaves the 8px square.
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const handleMove = (event: ReactPointerEvent<Element>) => {
        const gesture = gestureRef.current;
        if (!gesture || gesture.type !== "resize") return;
        const point = screenToCanvas(event.clientX, event.clientY);
        if (
            !gesture.moved &&
            Math.hypot(point.x - gesture.startX, point.y - gesture.startY) *
                view.scale <
                DRAG_THRESHOLD_PX
        ) {
            // Same threshold as drags so double-clicking near a handle never
            // nudges the geometry by a pixel.
            return;
        }
        gesture.moved = true;
        const payload = resizePayload(
            gesture.item,
            gesture.handle,
            point.x,
            point.y,
        );
        // Items without resize support (strokes, text) return null from the
        // geometry helper; skip the preview rather than writing an invalid box.
        if (!payload) return;
        gesture.lastPayload = payload;
        setPreviewItem({ id: gesture.item.id, payload });
    };

    const handleUp = () => {
        const gesture = gestureRef.current;
        if (!gesture || gesture.type !== "resize") return;
        gestureRef.current = null;
        setPreviewItem(null);
        // Unmoved handle presses are just clicks and should not rewrite the row.
        if (gesture.moved) {
            void saveItem(toSaveInput(gesture.item, gesture.lastPayload));
        }
    };

    return {
        previewItem,
        itemDown,
        itemMove,
        itemUp,
        handleDown,
        handleMove,
        handleUp,
    };
}
