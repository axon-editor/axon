/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    createPaneNode,
    createSplitNode,
    flattenPaneIds,
    sanitizeLayoutNode,
} from "../../lib/layout/tree/layoutTree";
import { sanitizeRestoredLayout } from "@axon-editor/renderer/shared/lib/workspace/workspaceSession";
import { type Layout } from "../../lib/layout/types";
import { type FileNode } from "@axon-editor/renderer/shared/lib/backend/api";

const workspaceTree: FileNode = {
    name: "workspace",
    path: "/workspace",
    is_dir: true,
    children: [
        {
            name: "a.ts",
            path: "/workspace/a.ts",
            is_dir: false,
        },
        {
            name: "b.ts",
            path: "/workspace/b.ts",
            is_dir: false,
        },
        {
            name: "c.ts",
            path: "/workspace/c.ts",
            is_dir: false,
        },
    ],
};

describe("layout tree sanitization", () => {
    it("drops invalid and duplicate leaves while preserving valid weights", () => {
        const validPaneIds = new Set(["pane-a", "pane-b"]);
        const root = sanitizeLayoutNode(
            {
                kind: "split",
                id: "split-root",
                orientation: "horizontal",
                children: [
                    createPaneNode("pane-a"),
                    createPaneNode("pane-a"),
                    createPaneNode("missing"),
                    createPaneNode("pane-b"),
                ],
                sizes: [3, 1, 1, 1],
            },
            validPaneIds,
        );

        expect(root).toMatchObject({
            kind: "split",
            id: "split-root",
            sizes: [3, 1],
        });
        expect(root ? flattenPaneIds(root) : []).toEqual(["pane-a", "pane-b"]);
    });

    it("migrates a legacy flat vertical layout into a flat split tree", () => {
        const legacyLayout = {
            panes: [
                {
                    id: "pane-a",
                    openTabs: ["/workspace/a.ts"],
                    activeFile: "/workspace/a.ts",
                    dirtyFiles: {},
                    pinnedTabs: [],
                },
                {
                    id: "pane-b",
                    openTabs: ["/workspace/b.ts"],
                    activeFile: "/workspace/b.ts",
                    dirtyFiles: {},
                    pinnedTabs: [],
                },
            ],
            activePaneId: "pane-b",
            splitDirection: "vertical",
        } as unknown as Layout;
        const restored = sanitizeRestoredLayout(legacyLayout, workspaceTree);

        expect(restored.root).toMatchObject({
            kind: "split",
            orientation: "vertical",
        });
        expect(flattenPaneIds(restored.root)).toEqual(["pane-a", "pane-b"]);
        expect(restored.activePaneId).toBe("pane-b");
        expect(restored.maximizedPaneId).toBeNull();
    });

    it("rebuilds a tree that lost a restored pane and keeps valid nested siblings", () => {
        const layout = {
            panes: [
                {
                    id: "pane-a",
                    openTabs: ["/workspace/a.ts"],
                    activeFile: "/workspace/a.ts",
                    dirtyFiles: {},
                    pinnedTabs: [],
                },
                {
                    id: "pane-b",
                    openTabs: ["/workspace/b.ts"],
                    activeFile: "/workspace/b.ts",
                    dirtyFiles: {},
                    pinnedTabs: [],
                },
            ],
            activePaneId: "pane-a",
            root: createSplitNode("horizontal", [createPaneNode("pane-a")]),
            maximizedPaneId: "pane-a",
        } as Layout;
        const restored = sanitizeRestoredLayout(layout, workspaceTree);

        expect(restored.root).toMatchObject({
            kind: "split",
            orientation: "horizontal",
        });
        expect(flattenPaneIds(restored.root)).toEqual(["pane-a", "pane-b"]);
        expect(restored.maximizedPaneId).toBe("pane-a");
    });
});
