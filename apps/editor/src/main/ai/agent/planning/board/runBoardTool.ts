/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    PLANNING_BOARD_DEFAULTS,
    PLANNING_BOARD_ITEM_KINDS,
    PLANNING_BOARD_SHAPE_KINDS,
    type PlanningBoardItem,
    type PlanningBoardItemKind,
    type PlanningBoardShapeKind,
    type SavePlanningBoardItemInput,
} from "../../../../../shared/planning/planning";
import {
    isPlanningBoardToolName,
    type PlanningBoardToolName,
} from "../../../../../shared/ai/planningTools";
import type { AiUiToolResult } from "../../../../../shared/ai/ai";
import { isSavePlanningBoardItemInput } from "../../../../planning/handlers/validateBoardItem";
import type { AgentPlanningAccess } from "../../planningAccess";

// Defaults mirror the canvas toolbar so an agent-created note looks like a
// human-created one instead of inventing a second visual language.
const DEFAULT_INK_COLOR = PLANNING_BOARD_DEFAULTS.inkColor;
const DEFAULT_STICKY_COLOR = PLANNING_BOARD_DEFAULTS.stickyColor;
const DEFAULT_STROKE_WIDTH = PLANNING_BOARD_DEFAULTS.strokeWidth;
const DEFAULT_SHAPE = "rect";
const DEFAULT_SHAPE_WIDTH = 120;
const DEFAULT_SHAPE_HEIGHT = 80;
const DEFAULT_TEXT_WIDTH = PLANNING_BOARD_DEFAULTS.textWidth;
const DEFAULT_FONT_SIZE = PLANNING_BOARD_DEFAULTS.fontSize;
const DEFAULT_STICKY_WIDTH = PLANNING_BOARD_DEFAULTS.stickyWidth;
const DEFAULT_STICKY_HEIGHT = PLANNING_BOARD_DEFAULTS.stickyHeight;
const DEFAULT_IMAGE_WIDTH = 240;
const DEFAULT_IMAGE_HEIGHT = 160;
const TEXT_LINE_HEIGHT = PLANNING_BOARD_DEFAULTS.lineHeight;
// Rough average glyph width in ems. It only sizes the stored text box when the
// agent omits height, so a slight miss is safer than under-sizing the row.
const AVERAGE_GLYPH_WIDTH_EM = 0.6;
const MIN_STROKE_POINT_COUNT = 2;
const MIN_STROKE_FLAT_LENGTH = MIN_STROKE_POINT_COUNT * 2;

type UnknownRecord = Record<string, unknown>;

interface BoardBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

function readOptionalNumber(args: UnknownRecord, key: string) {
    const value = args[key];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "number" || !Number.isFinite(value)) {
        // Reject bad types early so SQLite never receives NaN or a coerced string.
        throw new Error(`${key} must be a finite number.`);
    }
    return value;
}

function readOptionalString(args: UnknownRecord, key: string) {
    const value = args[key];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "string") throw new Error(`${key} must be a string.`);
    return value;
}

function readOptionalBoolean(args: UnknownRecord, key: string) {
    const value = args[key];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "boolean")
        throw new Error(`${key} must be a boolean.`);
    return value;
}

function readRequiredId(args: UnknownRecord) {
    const id = readOptionalString(args, "id");
    if (!id || !id.trim()) throw new Error("A board item id is required.");
    return id.trim();
}

function readOptionalPoints(args: UnknownRecord) {
    const raw = args.points;
    if (raw === undefined || raw === null) return undefined;
    // Some local models serialize arrays as JSON strings; accept both forms so
    // the tool stays usable without loosening number validation inside.
    let parsed: unknown = raw;
    if (typeof raw === "string") {
        try {
            parsed = JSON.parse(raw) as unknown;
        } catch {
            throw new Error("points must be a JSON array of numbers.");
        }
    }
    if (
        !Array.isArray(parsed) ||
        parsed.length < MIN_STROKE_FLAT_LENGTH ||
        parsed.length % 2 !== 0 ||
        !parsed.every(
            (entry) => typeof entry === "number" && Number.isFinite(entry),
        )
    ) {
        throw new Error(
            "points must be a flat [x, y, ...] array with at least two finite pairs.",
        );
    }
    return [...parsed] as number[];
}

function readBoardKind(args: UnknownRecord, required: boolean) {
    const raw = readOptionalString(args, "kind");
    if (raw === undefined) {
        if (required) throw new Error("A board item kind is required.");
        return undefined;
    }
    const kind = raw.trim();
    if (!PLANNING_BOARD_ITEM_KINDS.includes(kind as PlanningBoardItemKind)) {
        throw new Error(
            `kind must be one of: ${PLANNING_BOARD_ITEM_KINDS.join(", ")}.`,
        );
    }
    return kind as PlanningBoardItemKind;
}

function readShapeKind(args: UnknownRecord) {
    const raw = readOptionalString(args, "shape");
    if (raw === undefined) return undefined;
    const shape = raw.trim();
    if (!PLANNING_BOARD_SHAPE_KINDS.includes(shape as PlanningBoardShapeKind)) {
        throw new Error(
            `shape must be one of: ${PLANNING_BOARD_SHAPE_KINDS.join(", ")}.`,
        );
    }
    return shape as PlanningBoardShapeKind;
}

function strokeBounds(points: number[]): BoardBox {
    if (!points.length) return { x: 0, y: 0, width: 0, height: 0 };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let index = 0; index < points.length; index += 2) {
        minX = Math.min(minX, points[index]);
        maxX = Math.max(maxX, points[index]);
        minY = Math.min(minY, points[index + 1]);
        maxY = Math.max(maxY, points[index + 1]);
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function translatePoints(points: number[], dx: number, dy: number) {
    if (!dx && !dy) return points;
    const moved = points.slice();
    // Flat arrays alternate x/y, so every even index moves horizontally and the
    // odd index beside it moves vertically.
    for (let index = 0; index < moved.length; index += 2) {
        moved[index] += dx;
        moved[index + 1] += dy;
    }
    return moved;
}

function estimateTextHeight(text: string, width: number, fontSize: number) {
    const glyphWidth = Math.max(1, fontSize * AVERAGE_GLYPH_WIDTH_EM);
    const charsPerLine = Math.max(1, Math.floor(width / glyphWidth));
    // Count wrapped lines per explicit newline so multiline notes get a usable
    // hit box immediately instead of a one-line strip hiding half their text.
    const lineCount = text.split("\n").reduce((total, line) => {
        const lines = Math.max(1, Math.ceil(line.length / charsPerLine));
        return total + lines;
    }, 0);
    return Math.ceil(Math.max(1, lineCount) * fontSize * TEXT_LINE_HEIGHT);
}

function imageMimeType(src: string) {
    const match = /^data:(image\/[^;,]+)/i.exec(src);
    return match?.[1] ?? "image";
}

function summarizeItem(item: PlanningBoardItem, includeDetails: boolean) {
    const base = {
        id: item.id,
        kind: item.kind,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
    };
    if (item.kind === "stroke") {
        const bounds = strokeBounds(item.payload.points);
        return {
            ...base,
            ...bounds,
            color: item.payload.color,
            width: item.payload.width,
            pointCount: item.payload.points.length / 2,
            // List output stays compact; read output includes the point list so the
            // agent can patch geometry or trace existing ink accurately.
            ...(includeDetails ? { points: item.payload.points } : {}),
        };
    }
    if (item.kind === "shape") {
        return { ...base, ...item.payload };
    }
    if (item.kind === "text" || item.kind === "sticky") {
        return { ...base, ...item.payload };
    }
    // Inline data URLs can be megabytes, which would blow the model context.
    // Read and list both expose enough metadata to identify, move, resize,
    // relabel, or delete the image while keeping the bytes in SQLite.
    return {
        ...base,
        x: item.payload.x,
        y: item.payload.y,
        width: item.payload.width,
        height: item.payload.height,
        alt: item.payload.alt,
        mimeType: imageMimeType(item.payload.src),
        dataUrlLength: item.payload.src.length,
    };
}

function buildCreateInput(args: UnknownRecord): SavePlanningBoardItemInput {
    const kind = readBoardKind(args, true)!;
    const rawX = readOptionalNumber(args, "x");
    const rawY = readOptionalNumber(args, "y");
    const x = rawX ?? 0;
    const y = rawY ?? 0;
    const color = readOptionalString(args, "color");

    if (kind === "stroke") {
        const points = readOptionalPoints(args);
        if (!points) {
            throw new Error(
                "A stroke requires points as a flat [x, y, ...] array.",
            );
        }
        // Points are already canvas coordinates, so only shift the stroke when the
        // caller explicitly supplies x or y; omitted x/y must not snap ink to the
        // origin. When supplied, x/y addresses the bounding box top-left corner.
        const bounds = strokeBounds(points);
        const shouldPlace = rawX !== undefined || rawY !== undefined;
        const placed = translatePoints(
            points,
            shouldPlace ? (rawX ?? bounds.x) - bounds.x : 0,
            shouldPlace ? (rawY ?? bounds.y) - bounds.y : 0,
        );
        return {
            kind: "stroke",
            payload: {
                points: placed,
                color: color ?? DEFAULT_INK_COLOR,
                width:
                    readOptionalNumber(args, "width") ?? DEFAULT_STROKE_WIDTH,
            },
        };
    }

    if (kind === "shape") {
        return {
            kind: "shape",
            payload: {
                shape: readShapeKind(args) ?? DEFAULT_SHAPE,
                x,
                y,
                width: readOptionalNumber(args, "width") ?? DEFAULT_SHAPE_WIDTH,
                height:
                    readOptionalNumber(args, "height") ?? DEFAULT_SHAPE_HEIGHT,
                color: color ?? DEFAULT_INK_COLOR,
                strokeWidth:
                    readOptionalNumber(args, "strokeWidth") ??
                    DEFAULT_STROKE_WIDTH,
                filled: readOptionalBoolean(args, "filled") ?? false,
            },
        };
    }

    if (kind === "text") {
        const text = readOptionalString(args, "text");
        if (!text || !text.trim()) {
            throw new Error("A text item requires non-empty text.");
        }
        const width = readOptionalNumber(args, "width") ?? DEFAULT_TEXT_WIDTH;
        const fontSize =
            readOptionalNumber(args, "fontSize") ?? DEFAULT_FONT_SIZE;
        return {
            kind: "text",
            payload: {
                x,
                y,
                width,
                height:
                    readOptionalNumber(args, "height") ??
                    estimateTextHeight(text, width, fontSize),
                text,
                color: color ?? DEFAULT_INK_COLOR,
                fontSize,
            },
        };
    }

    if (kind === "sticky") {
        const text = readOptionalString(args, "text");
        if (!text || !text.trim()) {
            throw new Error("A sticky note requires non-empty text.");
        }
        return {
            kind: "sticky",
            payload: {
                x,
                y,
                width:
                    readOptionalNumber(args, "width") ?? DEFAULT_STICKY_WIDTH,
                height:
                    readOptionalNumber(args, "height") ?? DEFAULT_STICKY_HEIGHT,
                text,
                color: color ?? DEFAULT_STICKY_COLOR,
            },
        };
    }

    const src = readOptionalString(args, "src");
    if (!src) {
        throw new Error(
            "An image item requires an inline image data URL in src.",
        );
    }
    return {
        kind: "image",
        payload: {
            x,
            y,
            width: readOptionalNumber(args, "width") ?? DEFAULT_IMAGE_WIDTH,
            height: readOptionalNumber(args, "height") ?? DEFAULT_IMAGE_HEIGHT,
            src,
            alt: readOptionalString(args, "alt") ?? "",
        },
    };
}

function buildUpdateInput(
    item: PlanningBoardItem,
    args: UnknownRecord,
): SavePlanningBoardItemInput {
    // dx and dy apply after any absolute x/y patch, giving the model one way to
    // nudge any item kind without needing to know where it currently sits.
    const dx = readOptionalNumber(args, "dx") ?? 0;
    const dy = readOptionalNumber(args, "dy") ?? 0;
    const color = readOptionalString(args, "color");

    if (item.kind === "stroke") {
        let points = readOptionalPoints(args) ?? item.payload.points.slice();
        const targetX = readOptionalNumber(args, "x");
        const targetY = readOptionalNumber(args, "y");
        if (targetX !== undefined || targetY !== undefined) {
            // A stroke has no stored origin, so x/y addresses the bounding box top
            // left corner. This matches how selection bounds are presented to users.
            const bounds = strokeBounds(points);
            points = translatePoints(
                points,
                (targetX ?? bounds.x) - bounds.x,
                (targetY ?? bounds.y) - bounds.y,
            );
        }
        points = translatePoints(points, dx, dy);
        return {
            id: item.id,
            kind: "stroke",
            payload: {
                ...item.payload,
                points,
                color: color ?? item.payload.color,
                width: readOptionalNumber(args, "width") ?? item.payload.width,
            },
        };
    }

    const x = (readOptionalNumber(args, "x") ?? item.payload.x) + dx;
    const y = (readOptionalNumber(args, "y") ?? item.payload.y) + dy;
    const rawWidth = readOptionalNumber(args, "width");
    const rawHeight = readOptionalNumber(args, "height");
    const width = rawWidth ?? item.payload.width;
    const height = rawHeight ?? item.payload.height;

    if (item.kind === "shape") {
        return {
            id: item.id,
            kind: "shape",
            payload: {
                ...item.payload,
                shape: readShapeKind(args) ?? item.payload.shape,
                x,
                y,
                width,
                height,
                color: color ?? item.payload.color,
                strokeWidth:
                    readOptionalNumber(args, "strokeWidth") ??
                    item.payload.strokeWidth,
                filled:
                    readOptionalBoolean(args, "filled") ?? item.payload.filled,
            },
        };
    }

    if (item.kind === "text") {
        const patchedText = readOptionalString(args, "text");
        const text = patchedText ?? item.payload.text;
        if (!text.trim()) {
            // Clearing a text box in the UI deletes it, so an empty patch would
            // leave an invisible item behind. Force the explicit delete tool.
            throw new Error("Text cannot be empty; delete the item instead.");
        }
        const rawFontSize = readOptionalNumber(args, "fontSize");
        const fontSize = rawFontSize ?? item.payload.fontSize;
        const textOrBoxChanged =
            patchedText !== undefined ||
            rawWidth !== undefined ||
            rawFontSize !== undefined;
        return {
            id: item.id,
            kind: "text",
            payload: {
                ...item.payload,
                x,
                y,
                width,
                // Text boxes auto-grow in the UI; recompute an estimated height when
                // content or width changes unless the caller supplied an explicit one.
                height:
                    rawHeight ??
                    (textOrBoxChanged
                        ? estimateTextHeight(text, width, fontSize)
                        : item.payload.height),
                text,
                color: color ?? item.payload.color,
                fontSize,
            },
        };
    }

    if (item.kind === "sticky") {
        const text = readOptionalString(args, "text") ?? item.payload.text;
        if (!text.trim()) {
            throw new Error("Text cannot be empty; delete the item instead.");
        }
        return {
            id: item.id,
            kind: "sticky",
            payload: {
                ...item.payload,
                x,
                y,
                width,
                height,
                text,
                color: color ?? item.payload.color,
            },
        };
    }

    return {
        id: item.id,
        kind: "image",
        payload: {
            ...item.payload,
            x,
            y,
            width,
            height,
            src: readOptionalString(args, "src") ?? item.payload.src,
            alt: readOptionalString(args, "alt") ?? item.payload.alt,
        },
    };
}

function saveValidated(
    planning: AgentPlanningAccess,
    input: SavePlanningBoardItemInput,
) {
    // Agent arguments come from a model, so they pass the exact same guard as
    // renderer IPC before SQLite sees the payload.
    if (!isSavePlanningBoardItemInput(input)) {
        throw new Error(
            "Board item data is invalid. Check sizes, colors, text, points, and image data URL.",
        );
    }
    return planning.saveBoardItem(input);
}

function findItem(planning: AgentPlanningAccess, id: string) {
    return planning.listBoardItems().find((item) => item.id === id);
}

// Executes the Planning board-item tools after approval checks in the agent
// loop. All tools are synchronous because SQLite access is synchronous, and
// errors come back as tool results so the model can correct its arguments.
export function runBoardTool(input: {
    name: PlanningBoardToolName;
    args: UnknownRecord;
    callId: string;
    planning: AgentPlanningAccess;
}): AiUiToolResult {
    const { name, args, callId, planning } = input;
    if (!isPlanningBoardToolName(name)) {
        return { callId, ok: false, message: "Unknown board tool." };
    }
    try {
        if (name === "planning_board_list") {
            const kind = readBoardKind(args, false);
            const items = planning
                .listBoardItems()
                .filter((item) => !kind || item.kind === kind);
            return {
                callId,
                ok: true,
                result: JSON.stringify(
                    items.map((item) => summarizeItem(item, false)),
                ),
            };
        }

        if (name === "planning_board_read") {
            const id = readRequiredId(args);
            const item = findItem(planning, id);
            return item
                ? {
                      callId,
                      ok: true,
                      result: JSON.stringify(summarizeItem(item, true)),
                  }
                : { callId, ok: false, message: "Board item not found." };
        }

        if (name === "planning_board_delete") {
            const id = readRequiredId(args);
            return planning.deleteBoardItem(id)
                ? {
                      callId,
                      ok: true,
                      result: id,
                      message: "Board item deleted.",
                  }
                : { callId, ok: false, message: "Board item not found." };
        }

        if (name === "planning_board_create") {
            const saved = saveValidated(planning, buildCreateInput(args));
            return {
                callId,
                ok: true,
                result: JSON.stringify(summarizeItem(saved, true)),
            };
        }

        const id = readRequiredId(args);
        const existing = findItem(planning, id);
        if (!existing) {
            return { callId, ok: false, message: "Board item not found." };
        }
        const saved = saveValidated(planning, buildUpdateInput(existing, args));
        return {
            callId,
            ok: true,
            result: JSON.stringify(summarizeItem(saved, true)),
        };
    } catch (error) {
        return {
            callId,
            ok: false,
            message: error instanceof Error ? error.message : "unknown error",
        };
    }
}
