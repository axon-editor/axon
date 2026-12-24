/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { PointerEvent as ReactPointerEvent } from "react";
import type { PlanningBoardItem } from "@axon-editor/shared/planning/planning";
import type { CanvasTool, CanvasView } from "../model/canvasTools";
import { boundsOfItem } from "../geometry/itemGeometry";
import { resizeHandlesFor, type ResizeHandle } from "../geometry/itemResize";
import { SELECTION_COLOR } from "../model/canvasStyle";

// All overlay dimensions are screen pixels divided by scale, keeping handles
// and dashes the same physical size at every zoom level.
const HANDLE_SIZE_PX = 8;
const HANDLE_BORDER_PX = 1.5;
const HANDLE_RADIUS_PX = 2;
const OUTLINE_WIDTH_PX = 1;
const DASH_LENGTH_PX = 4;
const DASH_GAP_PX = 3;

interface Props {
    item: PlanningBoardItem | null;
    tool: CanvasTool;
    view: CanvasView;
    editing: boolean;
    onHandleDown: (
        event: ReactPointerEvent<Element>,
        handle: ResizeHandle,
    ) => void;
    onHandleMove: (event: ReactPointerEvent<Element>) => void;
    onHandleUp: () => void;
}

// Sits above every item layer so handles stay grabbable over sticky notes
// and images. Handles and outline are sized in screen pixels divided by the
// zoom scale, keeping them the same physical size at any zoom.
export default function SelectionOverlay(props: Props) {
    const { item } = props;
    // Nothing to frame when no item is selected. Handles only exist under the
    // select tool, and while an inline text editor is open the dashed editor
    // outline already shows the target, so the overlay steps aside.
    if (!item || props.tool !== "select" || props.editing) return null;
    const bounds = boundsOfItem(item);
    const handles = resizeHandlesFor(item);
    const scale = props.view.scale;
    const handleSize = HANDLE_SIZE_PX / scale;
    // Same SVG transform as the vector layer so boxes line up with geometry.
    const transform = `translate(${props.view.x} ${props.view.y}) scale(${scale})`;

    return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full">
            <g transform={transform}>
                <rect
                    x={bounds.x}
                    y={bounds.y}
                    width={bounds.width}
                    height={bounds.height}
                    fill="none"
                    stroke={SELECTION_COLOR}
                    strokeWidth={OUTLINE_WIDTH_PX / scale}
                    strokeDasharray={`${DASH_LENGTH_PX / scale} ${DASH_GAP_PX / scale}`}
                />
                {handles.map((point) => (
                    <rect
                        key={point.handle}
                        x={point.x - handleSize / 2}
                        y={point.y - handleSize / 2}
                        width={handleSize}
                        height={handleSize}
                        rx={HANDLE_RADIUS_PX / scale}
                        fill="#ffffff"
                        stroke={SELECTION_COLOR}
                        strokeWidth={HANDLE_BORDER_PX / scale}
                        style={{ pointerEvents: "all", cursor: point.cursor }}
                        onPointerDown={(event) =>
                            props.onHandleDown(event, point.handle)
                        }
                        onPointerMove={props.onHandleMove}
                        onPointerUp={props.onHandleUp}
                        onPointerCancel={props.onHandleUp}
                    />
                ))}
            </g>
        </svg>
    );
}
