/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export type PlanningDocumentKind =
    | "architecture"
    | "decision"
    | "task"
    | "note";

export interface PlanningDocument {
    id: string;
    kind: PlanningDocumentKind;
    title: string;
    content: string;
    pinned: boolean;
    // Board coordinates in canvas space; null until the card is placed or
    // dragged, which surfaces render as a deterministic default slot.
    boardX: number | null;
    boardY: number | null;
    createdAt: string;
    updatedAt: string;
}

export interface SavePlanningDocumentInput {
    id?: string;
    kind: PlanningDocumentKind;
    title: string;
    content: string;
    pinned?: boolean;
}

export interface PlanningWorkspaceSnapshot {
    root: string;
    documents: PlanningDocument[];
}

// Shared visual defaults so agent-created board items and the canvas toolbar
// produce the same look without two drifting copies of the values.
export const PLANNING_BOARD_DEFAULTS = {
    inkColor: "var(--axon-editor-foreground)",
    stickyColor: "#fde68a",
    strokeWidth: 2,
    textWidth: 280,
    fontSize: 16,
    lineHeight: 1.4,
    stickyWidth: 190,
    stickyHeight: 160,
} as const;

// Every item drawn on the board canvas is one of these kinds. The SQLite
// kind column is text, so new kinds never need a migration; older payloads
// keep their original shape. Kept as a runtime list too so tool schemas and
// argument validation share the exact same set instead of drifting copies.
export const PLANNING_BOARD_ITEM_KINDS = [
    "stroke",
    "shape",
    "text",
    "sticky",
    "image",
] as const;

export type PlanningBoardItemKind = (typeof PLANNING_BOARD_ITEM_KINDS)[number];

export const PLANNING_BOARD_SHAPE_KINDS = [
    "rect",
    "ellipse",
    "line",
    "arrow",
] as const;

export type PlanningBoardShapeKind =
    (typeof PLANNING_BOARD_SHAPE_KINDS)[number];

export interface PlanningBoardStrokePayload {
    // Flat [x, y, ...] pairs in canvas coordinates, independent of pan/zoom.
    points: number[];
    // Stored as a CSS value (often a var()) so strokes follow the theme
    // without being rewritten when the theme changes.
    color: string;
    // Line thickness; named width to match the row written before shapes
    // also needed a box width.
    width: number;
}

export interface PlanningBoardShapePayload {
    shape: PlanningBoardShapeKind;
    x: number;
    y: number;
    // Line and arrow boxes are signed so the stroke can run in any direction;
    // rect and ellipse boxes are normalized positive.
    width: number;
    height: number;
    color: string;
    strokeWidth: number;
    filled: boolean;
}

export interface PlanningBoardTextPayload {
    x: number;
    y: number;
    width: number;
    height: number;
    text: string;
    color: string;
    fontSize: number;
}

export interface PlanningBoardStickyPayload {
    x: number;
    y: number;
    width: number;
    height: number;
    text: string;
    color: string;
}

export interface PlanningBoardImagePayload {
    x: number;
    y: number;
    width: number;
    height: number;
    // Inline data URL so the image travels inside the workspace database with
    // its item and never depends on a temporary asset ticket after reload.
    src: string;
    alt: string;
}

export type PlanningBoardItemPayload =
    | PlanningBoardStrokePayload
    | PlanningBoardShapePayload
    | PlanningBoardTextPayload
    | PlanningBoardStickyPayload
    | PlanningBoardImagePayload;

interface PlanningBoardItemBase {
    id: string;
    createdAt: string;
    updatedAt: string;
}

// Discriminated by kind so renderers, hit testing, and persistence narrow
// the payload without casts.
export type PlanningBoardItem =
    | (PlanningBoardItemBase & {
          kind: "stroke";
          payload: PlanningBoardStrokePayload;
      })
    | (PlanningBoardItemBase & {
          kind: "shape";
          payload: PlanningBoardShapePayload;
      })
    | (PlanningBoardItemBase & {
          kind: "text";
          payload: PlanningBoardTextPayload;
      })
    | (PlanningBoardItemBase & {
          kind: "sticky";
          payload: PlanningBoardStickyPayload;
      })
    | (PlanningBoardItemBase & {
          kind: "image";
          payload: PlanningBoardImagePayload;
      });

export type SavePlanningBoardItemInput =
    | { id?: string; kind: "stroke"; payload: PlanningBoardStrokePayload }
    | { id?: string; kind: "shape"; payload: PlanningBoardShapePayload }
    | { id?: string; kind: "text"; payload: PlanningBoardTextPayload }
    | { id?: string; kind: "sticky"; payload: PlanningBoardStickyPayload }
    | { id?: string; kind: "image"; payload: PlanningBoardImagePayload };

// Pushed after agent writes so open boards and drawers refresh without waiting
// for a workspace switch or reload. The folder path lets each renderer ignore
// events for a workspace it no longer shows.
export interface PlanningChangedEvent {
    folderPath: string;
}
