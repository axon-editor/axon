/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { activatePane } from "../../lib/layout/navigation/paneActivation";
import {
    closePane,
    createInitialLayout,
    moveTabToNextPane,
    moveTabToSplit,
    setSplitSizes,
    splitPane,
    toggleMaximizedPane,
} from "../../lib/layout/manager/layoutManager";
import {
    createPaneNode,
    createSplitNode,
    flattenPaneIds,
} from "../../lib/layout/tree/layoutTree";
import { type Layout } from "../../lib/layout/types";

const createLayout = (): Layout => ({
    panes: [
        {
            id: "pane-one",
            openTabs: ["README.md"],
            activeFile: "README.md",
            dirtyFiles: {},
            pinnedTabs: [],
        },
        {
            id: "pane-two",
            openTabs: ["src/index.ts"],
            activeFile: "src/index.ts",
            dirtyFiles: {},
            pinnedTabs: [],
        },
    ],
    activePaneId: "pane-one",
    root: createSplitNode("horizontal", [
        createPaneNode("pane-one"),
        createPaneNode("pane-two"),
    ]),
    maximizedPaneId: null,
});

describe("activatePane", () => {
    it("preserves layout identity when the active pane receives another click", () => {
        const layout = createLayout();

        expect(activatePane(layout, "pane-one")).toBe(layout);
    });

    it("activates an existing sibling without changing its pane state", () => {
        const layout = createLayout();
        const nextLayout = activatePane(layout, "pane-two");

        expect(nextLayout).not.toBe(layout);
        expect(nextLayout.activePaneId).toBe("pane-two");
        expect(nextLayout.panes).toBe(layout.panes);
    });

    it("ignores stale pane IDs after the layout changes", () => {
        const layout = createLayout();

        expect(activatePane(layout, "removed-pane")).toBe(layout);
    });
});

describe("split layout management", () => {
    it("inserts a right split beside its target inside an existing row", () => {
        const layout = createLayout();
        const nextLayout = splitPane(layout, "pane-one", "right");
        const newPaneId = nextLayout.activePaneId;

        expect(nextLayout).not.toBe(layout);
        expect(newPaneId).not.toBe("pane-one");
        expect(nextLayout.panes.map((pane) => pane.id)).toEqual([
            "pane-one",
            newPaneId,
            "pane-two",
        ]);
        expect(flattenPaneIds(nextLayout.root)).toEqual([
            "pane-one",
            newPaneId,
            "pane-two",
        ]);
        expect(nextLayout.root).toMatchObject({
            kind: "split",
            orientation: "horizontal",
            sizes: [0.5, 0.5, 1],
        });
        expect(
            nextLayout.panes.find((pane) => pane.id === newPaneId),
        ).toMatchObject({
            openTabs: ["README.md"],
            activeFile: "README.md",
        });
    });

    it("nests a vertical split without rotating surrounding horizontal panes", () => {
        const layout = createLayout();
        const nextLayout = splitPane(layout, "pane-one", "down");
        const newPaneId = nextLayout.activePaneId;
        const root = nextLayout.root;

        expect(root.kind).toBe("split");
        if (root.kind !== "split") return;
        expect(root.orientation).toBe("horizontal");
        expect(root.children[0]).toMatchObject({
            kind: "split",
            orientation: "vertical",
        });
        expect(flattenPaneIds(root)).toEqual([
            "pane-one",
            newPaneId,
            "pane-two",
        ]);
    });

    it("collapses a nested split when its new pane closes", () => {
        const splitLayout = splitPane(createLayout(), "pane-one", "down");
        const newPaneId = splitLayout.activePaneId;
        const nextLayout = closePane(splitLayout, newPaneId);

        expect(nextLayout.panes.map((pane) => pane.id)).toEqual([
            "pane-one",
            "pane-two",
        ]);
        expect(nextLayout.root).toMatchObject({
            kind: "split",
            orientation: "horizontal",
        });
        expect(nextLayout.activePaneId).toBe("pane-two");
    });

    it("updates only the targeted split sizes and skips no-op commits", () => {
        const layout = createLayout();
        const splitId = layout.root.kind === "split" ? layout.root.id : "";
        const resized = setSplitSizes(layout, splitId, [2, 1]);

        expect(resized).not.toBe(layout);
        expect(resized.root).toMatchObject({ sizes: [2, 1] });
        expect(setSplitSizes(resized, splitId, [2, 1])).toBe(resized);
    });

    it("maximizes without deleting sibling panes and restores on toggle", () => {
        const layout = createLayout();
        const maximized = toggleMaximizedPane(layout, "pane-two");

        expect(maximized.maximizedPaneId).toBe("pane-two");
        expect(maximized.activePaneId).toBe("pane-two");
        expect(maximized.panes).toHaveLength(2);
        expect(toggleMaximizedPane(maximized, "pane-two").maximizedPaneId).toBe(
            null,
        );
        const singlePaneLayout = createInitialLayout();
        expect(
            toggleMaximizedPane(
                singlePaneLayout,
                singlePaneLayout.activePaneId,
            ),
        ).toBe(singlePaneLayout);
    });

    it("clears maximize when splitting a maximized pane", () => {
        const maximized = toggleMaximizedPane(createLayout(), "pane-one");
        const split = splitPane(maximized, "pane-one", "right");

        expect(split.maximizedPaneId).toBeNull();
        expect(split.panes).toHaveLength(3);
    });

    it("moves a dragged tab into a newly created split and closes an emptied source pane", () => {
        const layout = createLayout();
        const moved = moveTabToSplit(
            layout,
            "pane-two",
            "pane-one",
            "right",
            "src/index.ts",
        );

        expect(moved.panes.map((pane) => pane.id)).toEqual([
            "pane-one",
            moved.activePaneId,
        ]);
        expect(
            moved.panes.find((pane) => pane.id === moved.activePaneId)
                ?.activeFile,
        ).toBe("src/index.ts");
    });

    it("cycles tabs to the next visual pane", () => {
        const layout = createLayout();
        const moved = moveTabToNextPane(layout, "pane-one", "README.md");

        expect(
            moved.panes.find((pane) => pane.id === "pane-two")?.openTabs,
        ).toContain("README.md");
        expect(moved.activePaneId).toBe("pane-two");
    });
});
