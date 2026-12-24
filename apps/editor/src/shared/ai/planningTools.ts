/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    PLANNING_BOARD_ITEM_KINDS,
    PLANNING_BOARD_SHAPE_KINDS,
} from "../planning/planning";
import { type AiToolDefinition } from "./ai";

export const PLANNING_DOCUMENT_TOOL_NAMES = [
    "planning_list",
    "planning_read",
    "planning_search",
    "planning_create",
    "planning_update",
    "planning_delete",
] as const;

export const PLANNING_BOARD_TOOL_NAMES = [
    "planning_board_list",
    "planning_board_read",
    "planning_board_create",
    "planning_board_update",
    "planning_board_delete",
] as const;

export const PLANNING_TOOL_NAMES = [
    ...PLANNING_DOCUMENT_TOOL_NAMES,
    ...PLANNING_BOARD_TOOL_NAMES,
] as const;

export type PlanningDocumentToolName =
    (typeof PLANNING_DOCUMENT_TOOL_NAMES)[number];
export type PlanningBoardToolName = (typeof PLANNING_BOARD_TOOL_NAMES)[number];
export type PlanningToolName = (typeof PLANNING_TOOL_NAMES)[number];

export const PLANNING_WRITE_TOOL_NAMES = new Set<PlanningToolName>([
    "planning_create",
    "planning_update",
    "planning_delete",
    "planning_board_create",
    "planning_board_update",
    "planning_board_delete",
]);

type PlanningToolProperty = Record<string, unknown> & {
    type: string;
    description: string;
};

interface PlanningToolSpec {
    title: string;
    description: string;
    properties: Record<string, PlanningToolProperty>;
    required: string[];
}

const stringProperty = (description: string): PlanningToolProperty => ({
    type: "string",
    description,
});

const numberProperty = (description: string): PlanningToolProperty => ({
    type: "number",
    description,
});

// Shared geometry and style fields for both create and update tool calls.
// The response argument names mirror stored payload keys so the model can read
// an item, change only what it needs, and send the same vocabulary back.
const BOARD_ITEM_PROPERTIES: Record<string, PlanningToolProperty> = {
    x: numberProperty(
        "Canvas x coordinate. Boxed items use their left edge; strokes use the left edge of their bounding box when patched with x.",
    ),
    y: numberProperty(
        "Canvas y coordinate. Boxed items use their top edge; strokes use the top edge of their bounding box when patched with y.",
    ),
    width: numberProperty(
        "Canvas width. For strokes this is the line thickness instead; strokes have no box width.",
    ),
    height: numberProperty(
        "Canvas height. Lines and arrows allow negative height to point upward; boxed items need a positive height.",
    ),
    text: stringProperty(
        "Text shown by a text box or sticky note. Required and non-empty on create.",
    ),
    color: stringProperty(
        "CSS color for ink, shape stroke, text, or sticky background. Uses theme tokens like var(--axon-editor-foreground) by default.",
    ),
    shape: {
        type: "string",
        enum: [...PLANNING_BOARD_SHAPE_KINDS],
        description: "Geometry for a shape item.",
    },
    strokeWidth: numberProperty("Outline thickness for a shape item."),
    filled: {
        type: "boolean",
        description: "Whether a rect or ellipse gets a translucent fill.",
    },
    fontSize: numberProperty("Font size in canvas pixels for a text item."),
    points: {
        type: "array",
        items: { type: "number" },
        description:
            "Flat [x0, y0, x1, y1, ...] coordinate list for a stroke, with at least two points.",
    },
    src: stringProperty(
        "Inline data URL for an image item (data:image/...). Omitted from read output because it can be huge.",
    ),
    alt: stringProperty("Alternative text for an image item."),
};

const BOARD_UPDATE_ONLY_PROPERTIES: Record<string, PlanningToolProperty> = {
    dx: numberProperty("Horizontal translation applied after any x patch."),
    dy: numberProperty("Vertical translation applied after any y patch."),
    id: stringProperty("Board item id from planning_board_list."),
};

const PLANNING_TOOL_SPECS: Record<PlanningToolName, PlanningToolSpec> = {
    planning_list: {
        title: "List planning documents",
        description:
            "List the private planning documents (cards) for the current workspace. Use planning_board_list for items drawn on the whiteboard.",
        properties: {},
        required: [],
    },
    planning_read: {
        title: "Read planning document",
        description: "Read one private planning document by its id.",
        properties: { id: stringProperty("Planning document id.") },
        required: ["id"],
    },
    planning_search: {
        title: "Search planning documents",
        description:
            "Search private planning titles and content for the current workspace.",
        properties: { query: stringProperty("Text to search for.") },
        required: ["query"],
    },
    planning_create: {
        title: "Create planning document",
        description:
            "Create a private planning document outside the repository.",
        properties: {
            kind: stringProperty("architecture, decision, task, or note."),
            title: stringProperty("Document title."),
            content: stringProperty("Document content."),
        },
        required: ["kind", "title", "content"],
    },
    planning_update: {
        title: "Update planning document",
        description: "Update an existing private planning document.",
        properties: {
            id: stringProperty("Planning document id."),
            kind: stringProperty("architecture, decision, task, or note."),
            title: stringProperty("Document title."),
            content: stringProperty("Document content."),
        },
        required: ["id", "kind", "title", "content"],
    },
    planning_delete: {
        title: "Delete planning document",
        description: "Delete a private planning document by its id.",
        properties: { id: stringProperty("Planning document id.") },
        required: ["id"],
    },
    planning_board_list: {
        title: "List board items",
        description:
            "List everything on the Planning whiteboard for the current workspace as compact JSON: strokes, shapes, text boxes, sticky notes, and images with ids, bounds, colors, and text. Image data URLs are omitted. Read this before patching or deleting board items.",
        properties: {
            kind: {
                type: "string",
                enum: [...PLANNING_BOARD_ITEM_KINDS],
                description: "Optional item kind filter.",
            },
        },
        required: [],
    },
    planning_board_read: {
        title: "Read board item",
        description:
            "Read one Planning whiteboard item by id, including full geometry and text. Image items return metadata and alt text instead of the inline data URL.",
        properties: { id: stringProperty("Board item id.") },
        required: ["id"],
    },
    planning_board_create: {
        title: "Create board item",
        description:
            "Create an item on the Planning whiteboard. Kinds: stroke (freehand points), shape (rect, ellipse, line, arrow), text, sticky, or image. Positions are canvas coordinates; omitting a field uses a sensible default. Returns the saved item summary.",
        properties: {
            kind: {
                type: "string",
                enum: [...PLANNING_BOARD_ITEM_KINDS],
                description: "Item kind to create.",
            },
            ...BOARD_ITEM_PROPERTIES,
        },
        required: ["kind"],
    },
    planning_board_update: {
        title: "Patch board item",
        description:
            "Patch an existing Planning whiteboard item in place. Only supplied fields change; omitted fields keep their stored values. Use planning_board_read first, then send only the patch. dx and dy translate any item; x and y set box positions. Kind cannot be changed.",
        properties: {
            ...BOARD_UPDATE_ONLY_PROPERTIES,
            ...BOARD_ITEM_PROPERTIES,
        },
        required: ["id"],
    },
    planning_board_delete: {
        title: "Delete board item",
        description: "Delete one item from the Planning whiteboard by id.",
        properties: { id: stringProperty("Board item id.") },
        required: ["id"],
    },
};

export function isPlanningToolName(name: string): name is PlanningToolName {
    return PLANNING_TOOL_NAMES.includes(name as PlanningToolName);
}

export function isPlanningBoardToolName(
    name: string,
): name is PlanningBoardToolName {
    return PLANNING_BOARD_TOOL_NAMES.includes(name as PlanningBoardToolName);
}

export function planningToolSpec(name: string) {
    return isPlanningToolName(name) ? PLANNING_TOOL_SPECS[name] : undefined;
}

export function planningToolDefinitions(): AiToolDefinition[] {
    return PLANNING_TOOL_NAMES.map((name) => {
        const spec = PLANNING_TOOL_SPECS[name];
        return {
            type: "function",
            function: {
                name,
                description: spec.description,
                parameters: {
                    type: "object",
                    properties: spec.properties,
                    required: spec.required,
                },
            },
        };
    });
}
