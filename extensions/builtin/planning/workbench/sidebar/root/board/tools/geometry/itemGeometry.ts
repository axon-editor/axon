/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    PlanningBoardImagePayload,
    PlanningBoardItem,
    PlanningBoardItemPayload,
    PlanningBoardShapePayload,
    PlanningBoardStickyPayload,
    PlanningBoardStrokePayload,
    PlanningBoardTextPayload,
    SavePlanningBoardItemInput,
} from "@axon-editor/shared/planning/planning";

export interface ItemBounds {
    x: number;
    y: number;
    width: number;
    height: number;
}

export function boundsOfItem(item: PlanningBoardItem): ItemBounds {
    switch (item.kind) {
        case "stroke": {
            // Strokes have no stored box, so the bounding box is recomputed from
            // the flat point list every time selection or hit testing needs it.
            const points = item.payload.points;
            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            for (let index = 0; index < points.length; index += 2) {
                // Points are [x, y, x, y], so only even indices start a pair.
                minX = Math.min(minX, points[index]);
                maxX = Math.max(maxX, points[index]);
                minY = Math.min(minY, points[index + 1]);
                maxY = Math.max(maxY, points[index + 1]);
            }
            // An empty or malformed stroke has no sensible box; zero at the origin
            // keeps selection math finite instead of spreading Infinity.
            if (!Number.isFinite(minX))
                return { x: 0, y: 0, width: 0, height: 0 };
            return {
                x: minX,
                y: minY,
                width: maxX - minX,
                height: maxY - minY,
            };
        }
        case "shape": {
            const { x, y, width, height } = item.payload;
            // Lines and arrows carry signed width and height, so normalizing here
            // gives selection overlay a positive box in every drag direction.
            return {
                x: Math.min(x, x + width),
                y: Math.min(y, y + height),
                width: Math.abs(width),
                height: Math.abs(height),
            };
        }
        default:
            // Text, sticky notes, and images all store a normalized top-left box.
            return {
                x: item.payload.x,
                y: item.payload.y,
                width: item.payload.width,
                height: item.payload.height,
            };
    }
}

export function translatePayload(
    item: PlanningBoardItem,
    dx: number,
    dy: number,
): PlanningBoardItemPayload {
    if (item.kind === "stroke") {
        // Copy before mutating so the stored item keeps its old points until the
        // gesture commits; preview rendering relies on the original staying put.
        const points = item.payload.points.slice();
        for (let index = 0; index < points.length; index += 2) {
            points[index] += dx;
            points[index + 1] += dy;
        }
        return { ...item.payload, points };
    }
    // Every other item kind stores a top-left x/y pair, so a move is a plain
    // addition to those two fields.
    return { ...item.payload, x: item.payload.x + dx, y: item.payload.y + dy };
}

// Narrows a generic preview payload back to the item's own kind so the
// persistence call stays type-safe without casts at every call site.
export function toSaveInput(
    item: PlanningBoardItem,
    payload: PlanningBoardItemPayload,
): SavePlanningBoardItemInput {
    switch (item.kind) {
        case "stroke":
            // Gestures keep the item kind fixed; the cast is the bridge from the
            // shared union back to the member the gesture actually produced.
            return {
                id: item.id,
                kind: "stroke",
                payload: payload as PlanningBoardStrokePayload,
            };
        case "shape":
            return {
                id: item.id,
                kind: "shape",
                payload: payload as PlanningBoardShapePayload,
            };
        case "text":
            return {
                id: item.id,
                kind: "text",
                payload: payload as PlanningBoardTextPayload,
            };
        case "sticky":
            return {
                id: item.id,
                kind: "sticky",
                payload: payload as PlanningBoardStickyPayload,
            };
        case "image":
            return {
                id: item.id,
                kind: "image",
                payload: payload as PlanningBoardImagePayload,
            };
    }
}
