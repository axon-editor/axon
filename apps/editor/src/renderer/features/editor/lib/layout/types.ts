/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Core data types for the editor layout and pane management.
// Panes are independent editor instances each with their own tab list.
// Layout holds all panes, the split tree that positions them, and which pane is focused.

export interface Pane {
    id: string;
    openTabs: string[];
    activeFile: string | null;
    dirtyFiles: Record<string, boolean>;
    pinnedTabs: string[];
}

export type SplitDirection = "right" | "left" | "up" | "down";
export type SplitOrientation = "horizontal" | "vertical";

export interface PaneLayoutNode {
    kind: "pane";
    paneId: string;
}

export interface SplitLayoutNode {
    kind: "split";
    id: string;
    orientation: SplitOrientation;
    children: LayoutNode[];
    // Weights are relative flex grow values instead of pixels so saved sessions
    // restore proportionally across window sizes and display scale changes.
    sizes: number[];
}

export type LayoutNode = PaneLayoutNode | SplitLayoutNode;

export interface Layout {
    panes: Pane[];
    activePaneId: string;
    root: LayoutNode;
    // Maximizing hides sibling panes without deleting them. Keeping this as a
    // layout field means the restored workspace can return to the same split
    // arrangement without rewriting the tree.
    maximizedPaneId: string | null;
}
