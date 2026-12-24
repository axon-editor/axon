/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { AXON_PLANNING_BOARD_TAB_PATH } from "@axon-builtin-planning/boardTab/model/boardTabPath";
import { createHtmlPreviewTabPath } from "@axon-builtin-html-preview/lib/htmlPreviewTabs";
import type { Layout } from "@axon-editor/renderer/features/editor/lib/layout/types";
import {
    createPaneNode,
    createSplitNode,
} from "@axon-editor/renderer/features/editor/lib/layout/tree/layoutTree";
import { findPaneForTab, getTabInfo, listTabInfos } from "./tabInfo";

const createLayout = (): Layout => ({
    activePaneId: "pane-main",
    root: createSplitNode("horizontal", [
        createPaneNode("pane-main"),
        createPaneNode("pane-side"),
    ]),
    maximizedPaneId: null,
    panes: [
        {
            id: "pane-main",
            openTabs: [
                "/workspace/src/app.ts",
                createHtmlPreviewTabPath("/workspace/index.html"),
            ],
            activeFile: "/workspace/src/app.ts",
            dirtyFiles: { "/workspace/src/app.ts": true },
            pinnedTabs: ["/workspace/src/app.ts"],
        },
        {
            id: "pane-side",
            openTabs: [AXON_PLANNING_BOARD_TAB_PATH, "/workspace/src/app.ts"],
            activeFile: AXON_PLANNING_BOARD_TAB_PATH,
            dirtyFiles: {},
            pinnedTabs: [],
        },
    ],
});

describe("tabs model", () => {
    it("builds serialized metadata for file-backed and virtual tabs", () => {
        const layout = createLayout();

        expect(getTabInfo(layout, "/workspace/src/app.ts")).toEqual({
            path: "/workspace/src/app.ts",
            filePath: "/workspace/src/app.ts",
            title: "app.ts",
            tooltip: "/workspace/src/app.ts",
            active: true,
            virtual: false,
            fileBacked: true,
            pinned: true,
        });

        expect(
            getTabInfo(
                layout,
                createHtmlPreviewTabPath("/workspace/index.html"),
            ),
        ).toEqual({
            path: createHtmlPreviewTabPath("/workspace/index.html"),
            filePath: "/workspace/index.html",
            title: "index.html preview",
            tooltip: "HTML preview: /workspace/index.html",
            active: false,
            virtual: true,
            fileBacked: true,
            pinned: false,
        });

        expect(getTabInfo(layout, AXON_PLANNING_BOARD_TAB_PATH)).toEqual({
            path: AXON_PLANNING_BOARD_TAB_PATH,
            filePath: null,
            title: "Planning Board",
            tooltip: "Planning board for this workspace",
            active: false,
            virtual: true,
            fileBacked: false,
            pinned: false,
        });
    });

    it("prefers the active pane when resolving duplicate tab paths", () => {
        const layout = createLayout();

        expect(findPaneForTab(layout, "/workspace/src/app.ts")?.id).toBe(
            "pane-main",
        );
        expect(listTabInfos(layout)).toHaveLength(4);
        expect(
            listTabInfos(layout).filter(
                (tab) => tab.path === "/workspace/src/app.ts",
            ),
        ).toEqual([
            expect.objectContaining({ active: true }),
            expect.objectContaining({ active: false }),
        ]);
    });
});
