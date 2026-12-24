/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { TabInfo } from "@axon/tabs-api";
import {
    getFileBackedTabPath,
    getTabDisplayName,
    getTabTooltipLabel,
    isVirtualTabPath,
} from "@axon-editor/renderer/features/editor/lib/layout/navigation/tabIdentity";
import type {
    Layout,
    Pane,
} from "@axon-editor/renderer/features/editor/lib/layout/types";

const buildTabInfo = (layout: Layout, pane: Pane, tabPath: string): TabInfo => {
    // File-backed previews resolve back to their source file, while generated
    // surfaces such as settings and the planning board stay null.
    const filePath = getFileBackedTabPath(tabPath);
    return {
        path: tabPath,
        filePath,
        title: getTabDisplayName(tabPath),
        tooltip: getTabTooltipLabel(tabPath),
        active: layout.activePaneId === pane.id && pane.activeFile === tabPath,
        virtual: isVirtualTabPath(tabPath),
        fileBacked: filePath !== null,
        pinned: (pane.pinnedTabs ?? []).includes(tabPath),
    };
};

export const findPaneForTab = (layout: Layout, tabPath: string) => {
    // Prefer the active pane when the same tab is open in more than one pane so
    // close and reveal target what the user is currently looking at.
    const activePane = layout.panes.find(
        (pane) => pane.id === layout.activePaneId,
    );
    if (activePane?.openTabs.includes(tabPath)) return activePane;
    return layout.panes.find((pane) => pane.openTabs.includes(tabPath)) ?? null;
};

export const getTabInfo = (layout: Layout, tabPath: string): TabInfo | null => {
    const pane = findPaneForTab(layout, tabPath);
    if (!pane) return null;
    return buildTabInfo(layout, pane, tabPath);
};

export const listTabInfos = (layout: Layout): TabInfo[] => {
    // Return every open tab in pane order. Duplicate files across split panes
    // remain separate entries, and only the active pane's active tab is marked
    // active so callers can tell which tab has focus.
    return layout.panes.flatMap((pane) =>
        pane.openTabs.map((tabPath) => buildTabInfo(layout, pane, tabPath)),
    );
};
