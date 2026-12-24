/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    PlanningBoardItem,
    PlanningBoardItemPayload,
} from "@axon-editor/shared/planning/planning";
import { MIN_BOX_SIZE } from "../model/canvasStyle";
import { boundsOfItem } from "./itemGeometry";

export type ResizeHandle = "nw" | "ne" | "sw" | "se" | "start" | "end";

export interface ResizeHandlePoint {
    handle: ResizeHandle;
    x: number;
    y: number;
    cursor: string;
}

// Shapes can be resized below the note minimum so a thin drag still yields a
// visible rectangle; one canvas unit is the smallest meaningful extent.
const MIN_SHAPE_SIZE = 1;

const cornerHandles = (
    x: number,
    y: number,
    width: number,
    height: number,
): ResizeHandlePoint[] => [
    // Cursors match the diagonal the handle pulls along so the pointer does
    // not lie about which way the corner will move.
    { handle: "nw", x, y, cursor: "nwse-resize" },
    { handle: "ne", x: x + width, y, cursor: "nesw-resize" },
    { handle: "sw", x, y: y + height, cursor: "nesw-resize" },
    { handle: "se", x: x + width, y: y + height, cursor: "nwse-resize" },
];

export function resizeHandlesFor(item: PlanningBoardItem): ResizeHandlePoint[] {
    if (item.kind === "shape") {
        const payload = item.payload;
        if (payload.shape === "line" || payload.shape === "arrow") {
            // Connectors resize from their two endpoints instead of a box, because
            // dragging a corner would change both ends and lose the direction.
            return [
                { handle: "start", x: payload.x, y: payload.y, cursor: "move" },
                {
                    handle: "end",
                    x: payload.x + payload.width,
                    y: payload.y + payload.height,
                    cursor: "move",
                },
            ];
        }
        const bounds = boundsOfItem(item);
        return cornerHandles(bounds.x, bounds.y, bounds.width, bounds.height);
    }
    if (item.kind === "sticky" || item.kind === "image") {
        const payload = item.payload;
        // Sticky notes and images start normalized, so their stored box is the
        // handle box without recomputing bounds.
        return cornerHandles(
            payload.x,
            payload.y,
            payload.width,
            payload.height,
        );
    }
    // Strokes and text move as whole objects: scaling ink would change every
    // stored point and text reflows instead of stretching like a rectangle.
    return [];
}

const anchorForHandle = (
    bounds: ReturnType<typeof boundsOfItem>,
    handle: ResizeHandle,
) => ({
    // The corner opposite the dragged handle stays pinned; every resize is
    // computed from that anchor so the box grows toward the pointer.
    x: handle === "nw" || handle === "sw" ? bounds.x + bounds.width : bounds.x,
    y: handle === "nw" || handle === "ne" ? bounds.y + bounds.height : bounds.y,
});

const boxTowardsPointer = (
    anchorX: number,
    anchorY: number,
    pointerX: number,
    pointerY: number,
    minSize: number,
) => {
    // Sign captures which side of the anchor the pointer crossed, letting the
    // pointer drag past the opposite edge and flip the box without flipping the
    // anchor.
    const signX = pointerX < anchorX ? -1 : 1;
    const signY = pointerY < anchorY ? -1 : 1;
    // Clamp the extent while preserving the pointer direction; without this a
    // fast drag through the anchor would produce a zero or negative box.
    const width = Math.max(minSize, Math.abs(pointerX - anchorX));
    const height = Math.max(minSize, Math.abs(pointerY - anchorY));
    return {
        x: signX > 0 ? anchorX : anchorX - width,
        y: signY > 0 ? anchorY : anchorY - height,
        width,
        height,
    };
};

export function resizePayload(
    item: PlanningBoardItem,
    handle: ResizeHandle,
    pointerX: number,
    pointerY: number,
): PlanningBoardItemPayload | null {
    if (item.kind === "shape") {
        const payload = item.payload;
        if (payload.shape === "line" || payload.shape === "arrow") {
            if (handle === "start") {
                // Moving the start point keeps the end point fixed, so width and
                // height are recomputed relative to the new start.
                return {
                    ...payload,
                    x: pointerX,
                    y: pointerY,
                    width: payload.x + payload.width - pointerX,
                    height: payload.y + payload.height - pointerY,
                };
            }
            if (handle === "end") {
                // The end point is derived from start plus signed size; rewriting
                // width/height is enough to move the tip and keep the start pinned.
                return {
                    ...payload,
                    width: pointerX - payload.x,
                    height: pointerY - payload.y,
                };
            }
            // Corner handles do not exist for connectors; ignore stale handle ids
            // instead of corrupting the payload shape.
            return null;
        }
        if (handle === "start" || handle === "end") return null;
        const bounds = boundsOfItem(item);
        const anchor = anchorForHandle(bounds, handle);
        const box = boxTowardsPointer(
            anchor.x,
            anchor.y,
            pointerX,
            pointerY,
            MIN_SHAPE_SIZE,
        );
        // Shallow merge keeps color, strokeWidth, filled, and shape untouched
        // while replacing only the geometry.
        return { ...payload, ...box };
    }
    if (item.kind === "sticky" || item.kind === "image") {
        if (handle === "start" || handle === "end") return null;
        const bounds = boundsOfItem(item);
        // Notes and pictures clamp to a readable minimum; shapes stay editable
        // down to a hairline so long arrows can start from a small drag.
        const anchor = anchorForHandle(bounds, handle);
        const box = boxTowardsPointer(
            anchor.x,
            anchor.y,
            pointerX,
            pointerY,
            MIN_BOX_SIZE,
        );
        return { ...item.payload, ...box };
    }
    // Strokes and text have no handles, so any resize request for them is a
    // no-op and the gesture hook simply skips saving.
    return null;
}
