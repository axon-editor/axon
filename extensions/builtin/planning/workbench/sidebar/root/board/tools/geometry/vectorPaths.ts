/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { MIN_STROKE_FLAT_LENGTH } from "../model/canvasTools";

// Freehand ink is rendered as quadratic curves through the midpoints between
// samples. A plain polyline shows every pointer sample as a corner, which is
// what makes hand-drawn strokes look jagged at normal mouse polling rates.
//
// Wings angle roughly 26 degrees off the shaft: wide enough to read as an
// arrowhead at small stroke widths without looking like a chevron.
const ARROW_WING_SPREAD_RADIANS = Math.PI / 7;

export function buildStrokePath(points: number[]) {
    if (points.length < MIN_STROKE_FLAT_LENGTH) return "";
    if (points.length === MIN_STROKE_FLAT_LENGTH) {
        // Two points have no midpoint to curve through, so a straight segment is
        // the only valid path and also avoids a degenerate quadratic.
        return `M ${points[0]} ${points[1]} L ${points[2]} ${points[3]}`;
    }
    let path = `M ${points[0]} ${points[1]}`;
    // Each iteration uses the current sample as the control point and the
    // midpoint to the next sample as the end point, so the curve stays smooth
    // across corners instead of passing through every noisy pointer sample.
    for (let index = 2; index < points.length - 2; index += 2) {
        const midX = (points[index] + points[index + 2]) / 2;
        const midY = (points[index + 1] + points[index + 3]) / 2;
        path += ` Q ${points[index]} ${points[index + 1]} ${midX} ${midY}`;
    }
    // The loop stops before the final sample; a closing line lands the stroke
    // exactly under the pointer-up position instead of one midpoint short.
    const last = points.length - 2;
    path += ` L ${points[last]} ${points[last + 1]}`;
    return path;
}

// Two short wings back from the tip; the caller strokes this path with the
// same width, cap, and join as the shaft so the head matches the line.
export function buildArrowHeadPath(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    size: number,
) {
    // atan2 gives the shaft direction so both wings rotate with the arrow no
    // matter which quadrant it was dragged into.
    const angle = Math.atan2(endY - startY, endX - startX);
    const leftX = endX - size * Math.cos(angle - ARROW_WING_SPREAD_RADIANS);
    const leftY = endY - size * Math.sin(angle - ARROW_WING_SPREAD_RADIANS);
    const rightX = endX - size * Math.cos(angle + ARROW_WING_SPREAD_RADIANS);
    const rightY = endY - size * Math.sin(angle + ARROW_WING_SPREAD_RADIANS);
    return `M ${leftX} ${leftY} L ${endX} ${endY} L ${rightX} ${rightY}`;
}
