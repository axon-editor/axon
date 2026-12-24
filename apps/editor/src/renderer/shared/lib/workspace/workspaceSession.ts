/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type FileNode } from "../backend/api";
import { createInitialLayout } from "../../../features/editor/lib/layout/manager/layoutManager";
import {
    createFlatTree,
    flattenPaneIds,
    orderPanesByTree,
    sanitizeLayoutNode,
} from "../../../features/editor/lib/layout/tree/layoutTree";
import {
    type Layout,
    type SplitOrientation,
} from "../../../features/editor/lib/layout/types";
import {
    getTabFilePath,
    isVirtualTabPath,
} from "../../../features/editor/lib/layout/navigation/tabIdentity";
import { isWelcomeTabPath } from "../../../features/onboarding/lib/welcomeTab";
import { isCodeSnapshotTabPath } from "@axon-builtin-code-snapshot/lib/codeSnapshotTabs";
import { isSettingsTabPath } from "@axon-builtin-settings/settings/lib/ui/settingsTab";
import { isPlanningBoardTabPath } from "@axon-builtin-planning/boardTab/model/isPlanningBoardTabPath";
import { type BottomPanelTab } from "../../../../platform/panel/bottomPanel";
import {
    createWorkspaceRoot,
    normalizeWorkspaceRoots,
    type WorkspaceRoot,
} from "./workspaceRoots";

const SESSION_KEY = "axon:workspaceSession";

export interface WorkspaceSession {
    folderPath: string | null;
    roots: WorkspaceRoot[];
    activeRootId: string | null;
    layout: Layout;
    sidebarCollapsed: boolean;
    sidebarWidth: number;
    terminalOpen: boolean;
    bottomPanelOpen: boolean;
    bottomPanelTab: BottomPanelTab;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function collectFilePaths(node: FileNode, paths = new Set<string>()) {
    if (!node.is_dir) paths.add(node.path);
    for (const child of node.children ?? []) {
        collectFilePaths(child, paths);
    }
    return paths;
}

function parseWorkspaceSession(parsed: unknown): WorkspaceSession | null {
    try {
        if (!isRecord(parsed)) return null;
        if (
            parsed.folderPath !== null &&
            typeof parsed.folderPath !== "string"
        ) {
            return null;
        }

        const folderPath = parsed.folderPath;
        const roots = normalizeWorkspaceRoots(parsed.roots);
        const normalizedRoots =
            roots.length > 0
                ? roots
                : typeof folderPath === "string"
                  ? [createWorkspaceRoot(folderPath)]
                  : [];
        const activeRootId =
            typeof parsed.activeRootId === "string" &&
            normalizedRoots.some((root) => root.id === parsed.activeRootId)
                ? parsed.activeRootId
                : (normalizedRoots[0]?.id ?? null);

        return {
            folderPath,
            roots: normalizedRoots,
            activeRootId,
            layout: isRecord(parsed.layout)
                ? (parsed.layout as unknown as Layout)
                : createInitialLayout(),
            sidebarCollapsed: parsed.sidebarCollapsed === true,
            sidebarWidth:
                typeof parsed.sidebarWidth === "number"
                    ? Math.min(360, Math.max(176, parsed.sidebarWidth))
                    : 208,
            terminalOpen: parsed.terminalOpen === true,
            bottomPanelOpen: parsed.bottomPanelOpen === true,
            bottomPanelTab: "output",
        };
    } catch {
        return null;
    }
}

export async function loadWorkspaceSession(): Promise<WorkspaceSession | null> {
    const storedSession = parseWorkspaceSession(
        await window.axon.loadWorkspaceSession(),
    );
    if (storedSession) return storedSession;

    // Migrate the single legacy browser key once. New writes live in the main
    // process where each BrowserWindow has its own identity, so opening a second
    // workspace can no longer overwrite the first window's restore state.
    let legacyValue: unknown = null;
    try {
        legacyValue = JSON.parse(
            localStorage.getItem(SESSION_KEY) ?? "null",
        ) as unknown;
    } catch {
        legacyValue = null;
    }
    const legacySession = parseWorkspaceSession(legacyValue);
    if (legacySession) {
        await window.axon.saveWorkspaceSession(legacySession);
        localStorage.removeItem(SESSION_KEY);
    }
    return legacySession;
}

export async function saveWorkspaceSession(session: WorkspaceSession) {
    if (!session.folderPath && session.roots.length === 0) {
        await window.axon.clearWorkspaceSession();
        return;
    }

    await window.axon.saveWorkspaceSession(session);
}

export async function clearWorkspaceSession() {
    localStorage.removeItem(SESSION_KEY);
    await window.axon.clearWorkspaceSession();
}

export function sanitizeRestoredLayout(
    layout: Layout | null | undefined,
    tree: FileNode,
): Layout {
    const fallback = createInitialLayout();
    if (!layout || !Array.isArray(layout.panes) || layout.panes.length === 0) {
        return fallback;
    }

    const filePaths = collectFilePaths(tree);
    const isRestorableTab = (tab: string) => {
        // Welcome/onboarding is app-aware, not workspace-aware. Old sessions may
        // contain the virtual welcome tab from the period where it was used as the
        // generic initial layout; restoring that tab would make every folder switch
        // feel like first launch again, so workspace restore intentionally drops it.
        if (isWelcomeTabPath(tab)) return false;
        if (isCodeSnapshotTabPath(tab)) return false;
        // The settings tab is a task-scoped surface, not a document. It stays open
        // for the current session like any other tab, but reopening it on every
        // workspace restore would put users back in preferences they long finished.
        if (isSettingsTabPath(tab)) return false;
        // The board is a workspace-scoped surface the user deliberately opened as
        // a tab, so it comes back after restart. The virtual-tab rule below would
        // drop it because it resolves to no workspace file; settings/welcome/
        // snapshot stay excluded above because they are task-scoped.
        if (isPlanningBoardTabPath(tab)) return true;
        if (isVirtualTabPath(tab)) return filePaths.has(getTabFilePath(tab));
        return filePaths.has(tab);
    };
    const panes = layout.panes.slice(0, 5).map((pane) => {
        const openTabs = Array.isArray(pane.openTabs)
            ? pane.openTabs.filter(isRestorableTab)
            : [];
        const activeFile =
            pane.activeFile && openTabs.includes(pane.activeFile)
                ? pane.activeFile
                : (openTabs.at(-1) ?? null);

        const pinnedTabs = Array.isArray(pane.pinnedTabs)
            ? pane.pinnedTabs.filter((tab) => openTabs.includes(tab))
            : [];

        return {
            id: typeof pane.id === "string" ? pane.id : fallback.panes[0].id,
            openTabs,
            activeFile,
            dirtyFiles: {},
            // Older saved sessions were written before pinned tabs existed. I
            // normalize the shape here instead of forcing users to clear storage,
            // because restore should be boring even after Axon's layout model grows.
            pinnedTabs,
        };
    });

    // Older sessions stored a flat pane row plus one splitDirection. Reading
    // that field only as migration input keeps current layouts on the tree model
    // without forcing users to discard their saved tabs after upgrading.
    const rawLayout = layout as unknown as Record<string, unknown>;
    const fallbackOrientation: SplitOrientation =
        rawLayout.splitDirection === "vertical" ? "vertical" : "horizontal";
    const validPaneIds = new Set(panes.map((pane) => pane.id));
    // Shared across the recursive walk so a tree containing the same pane leaf
    // twice cannot pass validation and render duplicate pane ids.
    const seenPaneIds = new Set<string>();
    const sanitizedRoot = sanitizeLayoutNode(
        rawLayout.root,
        validPaneIds,
        seenPaneIds,
    );
    const sanitizedPaneIds = sanitizedRoot ? flattenPaneIds(sanitizedRoot) : [];
    // Pre-tree sessions saved only splitDirection and a flat pane list. Rebuild
    // their single split row or column, and also rebuild if a damaged tree lost
    // one of the restored panes so no tabs silently disappear.
    const root =
        sanitizedRoot && sanitizedPaneIds.length === panes.length
            ? sanitizedRoot
            : createFlatTree(
                  panes.map((pane) => pane.id),
                  fallbackOrientation,
              );
    const orderedPanes = orderPanesByTree(panes, root);
    const activePaneId = orderedPanes.some(
        (pane) => pane.id === layout.activePaneId,
    )
        ? layout.activePaneId
        : orderedPanes[0].id;
    const maximizedPaneId =
        orderedPanes.length > 1 &&
        typeof rawLayout.maximizedPaneId === "string" &&
        orderedPanes.some((pane) => pane.id === rawLayout.maximizedPaneId)
            ? rawLayout.maximizedPaneId
            : null;

    return {
        panes: orderedPanes,
        activePaneId,
        root,
        maximizedPaneId,
    };
}
