/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export type CanvasTool =
    | "select"
    | "pen"
    | "rect"
    | "ellipse"
    | "line"
    | "arrow"
    | "text"
    | "sticky"
    | "eraser";

// Alias for the four drag-to-draw tools so draft and preview code can narrow
// with isShapeTool and then pass the shape straight into payload creation.
export type ShapeCanvasTool = "rect" | "ellipse" | "line" | "arrow";

export interface CanvasView {
    x: number;
    y: number;
    scale: number;
}

// Tool switch keys follow whiteboard convention: single letters. The image
// picker is an action in the toolbar rather than a mode, so it has no key
// here.
export const CANVAS_TOOL_SHORTCUTS: Record<string, CanvasTool> = {
    v: "select",
    p: "pen",
    r: "rect",
    o: "ellipse",
    l: "line",
    a: "arrow",
    t: "text",
    s: "sticky",
    e: "eraser",
};

// Screen pixels the pointer must travel before an item press becomes a drag,
// mirroring the card threshold so clicks never nudge geometry.
export const DRAG_THRESHOLD_PX = 4;

// Flat [x, y, ...] list minimum for a drawable stroke: two points make a
// segment, and anything shorter has no visible geometry to render.
export const MIN_STROKE_FLAT_LENGTH = 4;

export const isShapeTool = (tool: CanvasTool): tool is ShapeCanvasTool =>
    // Comparing against all four ids explicitly instead of maintaining a list
    // keeps the type guard and the union in sync through the compiler.
    tool === "rect" ||
    tool === "ellipse" ||
    tool === "line" ||
    tool === "arrow";
