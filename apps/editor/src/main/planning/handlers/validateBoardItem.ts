/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    PLANNING_BOARD_SHAPE_KINDS,
    type PlanningBoardShapeKind,
    type SavePlanningBoardItemInput,
} from "../../../shared/planning/planning";

// Bounds keep a hostile or buggy renderer from writing unbounded rows while
// leaving ample room for real drawings: 10k points is a very long stroke, 20k
// characters is a long note, and the image cap fits a downscaled screenshot.
const MAX_STROKE_POINT_COUNT = 10_000;
const MIN_STROKE_POINT_COUNT = 2;
const MAX_ITEM_COLOR_LENGTH = 64;
const MAX_ITEM_STROKE_WIDTH = 64;
const MAX_ITEM_TEXT_LENGTH = 20_000;
const MAX_ITEM_ALT_LENGTH = 240;
const MAX_IMAGE_DATA_URL_LENGTH = 12_000_000;
const MAX_BOUND = 1_000_000;
const MIN_FONT_SIZE = 4;
const MAX_FONT_SIZE = 200;

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
    // Arrays also report typeof "object" and have numeric keys, so they must be
    // rejected explicitly before reading named payload fields from the value.
    Boolean(value) && typeof value === "object" && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
    // NaN and Infinity survive JSON round trips only as null, but a malformed
    // IPC call can still send them; both would break SVG path math downstream.
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= MAX_BOUND;

const isPositiveNumber = (value: unknown) =>
    isFiniteNumber(value) && (value as number) > 0;

const isColor = (value: unknown) =>
    // Colors are stored as CSS strings rather than parsed hex so theme tokens
    // like var(--axon-editor-foreground) keep working in both themes.
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_ITEM_COLOR_LENGTH;

const isText = (value: unknown) =>
    typeof value === "string" && value.length <= MAX_ITEM_TEXT_LENGTH;

const hasBox = (payload: UnknownRecord, allowSignedSize: boolean) => {
    if (
        !isFiniteNumber(payload.x) ||
        !isFiniteNumber(payload.y) ||
        !isFiniteNumber(payload.width) ||
        !isFiniteNumber(payload.height)
    ) {
        // Every boxed item needs finite coordinates before the renderer multiplies
        // them by the view transform.
        return false;
    }
    if (allowSignedSize) {
        // Lines and arrows store a signed width and height so one drag can point
        // in any direction; rects and ellipses store normalized positive boxes.
        return true;
    }
    return (
        (payload.width as number) > 0 &&
        (payload.height as number) > 0 &&
        // The upper bound is redundant with isFiniteNumber for ordinary values,
        // but it keeps the intent explicit right next to the size checks.
        (payload.width as number) <= MAX_BOUND &&
        (payload.height as number) <= MAX_BOUND
    );
};

// Payload shapes are validated per kind because the renderer trusts the
// stored payload once loaded; a malformed stroke or data URL must never
// reach the canvas.
const isValidPayload = (kind: string, raw: unknown) => {
    if (!isRecord(raw)) return false;
    switch (kind) {
        case "stroke": {
            const points = raw.points;
            return (
                // Four numbers is the minimum for a two-point stroke; half the array
                // length cap turns into the point-count bound shared with the client.
                Array.isArray(points) &&
                points.length >= MIN_STROKE_POINT_COUNT * 2 &&
                points.length <= MAX_STROKE_POINT_COUNT * 2 &&
                // Even length alone does not pair x/y correctly; every entry still
                // has to be a finite number before SVG receives the polyline.
                points.every(isFiniteNumber) &&
                isColor(raw.color) &&
                isPositiveNumber(raw.width) &&
                (raw.width as number) <= MAX_ITEM_STROKE_WIDTH
            );
        }
        case "shape":
            return (
                typeof raw.shape === "string" &&
                PLANNING_BOARD_SHAPE_KINDS.includes(
                    raw.shape as PlanningBoardShapeKind,
                ) &&
                hasBox(raw, true) &&
                isColor(raw.color) &&
                isPositiveNumber(raw.strokeWidth) &&
                (raw.strokeWidth as number) <= MAX_ITEM_STROKE_WIDTH &&
                // The fill flag is a boolean, not a truthy token: a string would
                // silently style every shape as filled in the renderer.
                typeof raw.filled === "boolean"
            );
        case "text":
            return (
                hasBox(raw, false) &&
                isText(raw.text) &&
                isColor(raw.color) &&
                isFiniteNumber(raw.fontSize) &&
                (raw.fontSize as number) >= MIN_FONT_SIZE &&
                (raw.fontSize as number) <= MAX_FONT_SIZE
            );
        case "sticky":
            return hasBox(raw, false) && isText(raw.text) && isColor(raw.color);
        case "image":
            return (
                hasBox(raw, false) &&
                typeof raw.src === "string" &&
                // Only inline data URLs are accepted: the board stores images inside
                // its own row instead of depending on a workspace asset ticket that
                // expires when the workspace closes.
                raw.src.startsWith("data:image/") &&
                raw.src.length <= MAX_IMAGE_DATA_URL_LENGTH &&
                typeof raw.alt === "string" &&
                raw.alt.length <= MAX_ITEM_ALT_LENGTH
            );
        default:
            // Unknown kinds are rejected rather than stored: the renderer would
            // have no branch to draw them and they would linger in the database.
            return false;
    }
};

export function isSavePlanningBoardItemInput(
    value: unknown,
): value is SavePlanningBoardItemInput {
    if (!isRecord(value)) return false;
    // Omitted ids mean insert; explicit ids mean update of an existing row.
    if (value.id !== undefined && typeof value.id !== "string") return false;
    return (
        typeof value.kind === "string" &&
        isValidPayload(value.kind, value.payload)
    );
}
