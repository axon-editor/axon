/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    MouseEvent as ReactMouseEvent,
    PointerEvent as ReactPointerEvent,
} from "react";
import type {
    PlanningBoardItem,
    PlanningBoardShapePayload,
} from "@axon-editor/shared/planning/planning";
import {
    MIN_STROKE_FLAT_LENGTH,
    type CanvasTool,
    type CanvasView,
} from "../model/canvasTools";
import type { CanvasStyle } from "../model/canvasStyle";
import { buildArrowHeadPath, buildStrokePath } from "../geometry/vectorPaths";
import type { DraftShapePreview } from "../state/useCanvasDraft";

// Screen pixels of eraser/select hit area around a stroke. Divided by the
// scale so a stroke stays equally easy to grab at every zoom level.
const HIT_TARGET_PX = 12;
// Filled shapes use a translucent wash instead of a solid fill so the grid
// and any cards behind a shape stay visible through it.
const FILL_OPACITY = 0.16;
const ARROW_HEAD_MIN = 12;
const ARROW_HEAD_STROKE_FACTOR = 3;
// SVG collapses zero-radius ellipses; floor preview and hit shapes at a tiny
// radius so a hairline drag stays grabbable.
const MIN_ELLIPSE_RADIUS = 0.5;
// Preview geometry is purely visual: zero hit width keeps the pointer on the
// canvas while the shape is still being dragged.
const PREVIEW_HIT_WIDTH = 0;
// Slightly translucent so the grid shows through the shape being dragged.
const PREVIEW_OPACITY = 0.85;

interface ShapeGeometryProps {
    payload: Pick<
        PlanningBoardShapePayload,
        | "shape"
        | "x"
        | "y"
        | "width"
        | "height"
        | "color"
        | "strokeWidth"
        | "filled"
    >;
    hitWidth: number;
}

function ShapeGeometry({ payload, hitWidth }: ShapeGeometryProps) {
    const { shape, x, y, width, height, color, strokeWidth, filled } = payload;
    // Shared paint attributes: round caps and joins keep stroke ends from
    // looking cut off and make pen strokes feel inked instead of boxy.
    const common = {
        fill: "none" as const,
        stroke: color,
        strokeWidth,
        strokeLinecap: "round" as const,
        strokeLinejoin: "round" as const,
    };
    if (shape === "line" || shape === "arrow") {
        // Connectors store signed width/height from start to end, so the tip is
        // simply start plus the signed vector.
        const startX = x;
        const startY = y;
        const endX = x + width;
        const endY = y + height;
        // Head size scales with the stroke width, with a floor so fine arrows
        // still read as arrows instead of a plain line.
        const head = buildArrowHeadPath(
            startX,
            startY,
            endX,
            endY,
            Math.max(ARROW_HEAD_MIN, strokeWidth * ARROW_HEAD_STROKE_FACTOR),
        );
        return (
            <>
                <line
                    x1={startX}
                    y1={startY}
                    x2={endX}
                    y2={endY}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={hitWidth}
                    strokeLinecap="round"
                />
                {shape === "arrow" && (
                    <path
                        d={head}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={hitWidth}
                    />
                )}
                <line {...common} x1={startX} y1={startY} x2={endX} y2={endY} />
                {shape === "arrow" && <path d={head} {...common} />}
            </>
        );
    }
    // Rects and ellipses can arrive from older previews with signed boxes, so
    // normalize once here before computing centers and radii.
    const left = Math.min(x, x + width);
    const top = Math.min(y, y + height);
    const boxWidth = Math.abs(width);
    const boxHeight = Math.abs(height);
    if (shape === "ellipse") {
        // SVG ellipse positions by center and radius, not top-left and size.
        const centerX = left + boxWidth / 2;
        const centerY = top + boxHeight / 2;
        return (
            <>
                <ellipse
                    cx={centerX}
                    cy={centerY}
                    rx={Math.max(boxWidth / 2, MIN_ELLIPSE_RADIUS)}
                    ry={Math.max(boxHeight / 2, MIN_ELLIPSE_RADIUS)}
                    fill="transparent"
                    stroke="transparent"
                    strokeWidth={hitWidth}
                />
                <ellipse
                    cx={centerX}
                    cy={centerY}
                    rx={boxWidth / 2}
                    ry={boxHeight / 2}
                    fill={filled ? color : "none"}
                    fillOpacity={filled ? FILL_OPACITY : undefined}
                    stroke={color}
                    strokeWidth={strokeWidth}
                />
            </>
        );
    }
    return (
        <>
            <rect
                x={left}
                y={top}
                width={boxWidth}
                height={boxHeight}
                fill="transparent"
                stroke="transparent"
                strokeWidth={hitWidth}
            />
            <rect
                x={left}
                y={top}
                width={boxWidth}
                height={boxHeight}
                fill={filled ? color : "none"}
                fillOpacity={filled ? FILL_OPACITY : undefined}
                stroke={color}
                strokeWidth={strokeWidth}
                strokeLinejoin="round"
            />
        </>
    );
}

interface Props {
    items: PlanningBoardItem[];
    liveStroke: number[] | null;
    previewShape: DraftShapePreview | null;
    style: CanvasStyle;
    view: CanvasView;
    tool: CanvasTool;
    onItemDown: (
        event: ReactPointerEvent<Element>,
        item: PlanningBoardItem,
    ) => void;
    onItemMove: (event: ReactPointerEvent<Element>) => void;
    onItemUp: () => void;
    onItemContextMenu: (
        event: ReactMouseEvent<Element>,
        item: PlanningBoardItem,
    ) => void;
}

// Strokes and shapes live in one full-size SVG that shares the card transform
// through its inner group. The SVG ignores the pointer itself so only drawn
// geometry intercepts presses under select and eraser; drawing tools let
// presses fall through to the canvas draft handler.
export default function VectorItemLayer(props: Props) {
    // SVG transform syntax is space separated (no commas), matching the HTML
    // layer numerically because both apply translate then scale around origin.
    const transform = `translate(${props.view.x} ${props.view.y}) scale(${props.view.scale})`;
    const hitWidth = (width: number) =>
        // The transparent hit stroke is measured in canvas units, so dividing the
        // screen-pixel target by scale keeps the grab area constant on screen.
        Math.max(width, HIT_TARGET_PX / props.view.scale);
    // Only select and eraser interact with vectors; under drawing tools the
    // entire group becomes pointer-transparent so ink can start on top of it.
    const interactive = props.tool === "select" || props.tool === "eraser";

    return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full">
            <g transform={transform}>
                {props.items.map((item) => {
                    if (item.kind === "stroke") {
                        const path = buildStrokePath(item.payload.points);
                        // Malformed or single-point strokes render nothing but still sit
                        // harmlessly in the list until validation or delete removes them.
                        if (!path) return null;
                        return (
                            <g
                                key={item.id}
                                data-board-item-id={item.id}
                                style={{
                                    pointerEvents: interactive
                                        ? "visiblePainted"
                                        : "none",
                                }}
                                onPointerDown={(event) =>
                                    props.onItemDown(event, item)
                                }
                                onPointerMove={props.onItemMove}
                                onPointerUp={props.onItemUp}
                                onPointerCancel={props.onItemUp}
                                onContextMenu={(event) =>
                                    props.onItemContextMenu(event, item)
                                }
                            >
                                <path
                                    d={path}
                                    fill="none"
                                    stroke="transparent"
                                    strokeWidth={hitWidth(item.payload.width)}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                                <path
                                    d={path}
                                    fill="none"
                                    stroke={item.payload.color}
                                    strokeWidth={item.payload.width}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </g>
                        );
                    }
                    if (item.kind === "shape") {
                        return (
                            <g
                                key={item.id}
                                data-board-item-id={item.id}
                                style={{
                                    pointerEvents: interactive
                                        ? "visiblePainted"
                                        : "none",
                                }}
                                onPointerDown={(event) =>
                                    props.onItemDown(event, item)
                                }
                                onPointerMove={props.onItemMove}
                                onPointerUp={props.onItemUp}
                                onPointerCancel={props.onItemUp}
                                onContextMenu={(event) =>
                                    props.onItemContextMenu(event, item)
                                }
                            >
                                <ShapeGeometry
                                    payload={item.payload}
                                    hitWidth={hitWidth(
                                        item.payload.strokeWidth,
                                    )}
                                />
                            </g>
                        );
                    }
                    // Text, sticky notes, and images render in the HTML layer above.
                    return null;
                })}
                {props.previewShape && (
                    <g
                        style={{ pointerEvents: "none" }}
                        opacity={PREVIEW_OPACITY}
                    >
                        <ShapeGeometry
                            payload={{
                                ...props.previewShape,
                                color: props.style.color,
                                strokeWidth: props.style.width,
                                filled: props.style.filled,
                            }}
                            hitWidth={PREVIEW_HIT_WIDTH}
                        />
                    </g>
                )}
                {props.liveStroke &&
                    props.liveStroke.length >= MIN_STROKE_FLAT_LENGTH && (
                        <path
                            d={buildStrokePath(props.liveStroke)}
                            fill="none"
                            stroke={props.style.color}
                            strokeWidth={props.style.width}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    )}
            </g>
        </svg>
    );
}
