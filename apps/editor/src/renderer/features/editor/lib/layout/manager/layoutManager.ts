/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Pure functions for manipulating the editor layout state.
// All functions take the current layout and return a new layout.
// The split tree controls visual geometry; pane tab data stays in a flat array
// because tabs, autosave, and extension APIs all address panes by id, not by
// tree position. Ordering that array from the tree after structural changes is
// what keeps visual navigation consistent with the rendered layout.
import { type Layout, type Pane, type SplitDirection } from "../types";
import {
    createLayoutId,
    createPaneNode,
    flattenPaneIds,
    insertPaneIntoTree,
    orderPanesByTree,
    removePaneFromTree,
    updateSplitSizesInTree,
} from "../tree/layoutTree";
import {
    createHtmlPreviewTabPath,
    isHtmlPreviewTabPath,
} from "@axon-builtin-html-preview/lib/htmlPreviewTabs";
import {
    createMarkdownPreviewTabPath,
    isMarkdownPreviewTabPath,
} from "@axon-builtin-markdown/lib/markdownPreviewTabs";
import {
    AXON_WELCOME_TAB_PATH,
    isWelcomeTabPath,
} from "@axon-editor/renderer/features/onboarding/lib/welcomeTab";
import { getTabFilePath } from "../navigation/tabIdentity";

// Splitting beyond five panes makes each Monaco instance too narrow to be
// useful and amplifies layout churn during divider drags.
export const MAX_PANES = 5;

// createPane creates a new empty pane with optional initial file
export const createPane = (activeFile?: string): Pane => ({
    id: createLayoutId("pane"),
    openTabs: activeFile ? [activeFile] : [],
    activeFile: activeFile ?? null,
    dirtyFiles: {},
    pinnedTabs: [],
});

// createInitialLayout creates the normal empty editor layout. This must not
// open onboarding by default because workspace switching, CLI folder opens, and
// invalid session recovery all use the initial layout as a safe fallback. If
// onboarding lived here, every new workspace would feel like a first-run app
// launch instead of a normal project switch.
export const createInitialLayout = (): Layout => {
    const pane = createPane();
    return {
        panes: [pane],
        activePaneId: pane.id,
        root: createPaneNode(pane.id),
        maximizedPaneId: null,
    };
};

// createWelcomeLayout is the explicit first-run/onboarding layout. Keeping it
// separate from createInitialLayout makes the product rule clear: welcome is a
// deliberate app-level experience, not the default state for every workspace
// that has no restored tabs yet.
export const createWelcomeLayout = (): Layout => {
    const pane = createPane(AXON_WELCOME_TAB_PATH);
    return {
        panes: [pane],
        activePaneId: pane.id,
        root: createPaneNode(pane.id),
        maximizedPaneId: null,
    };
};

// splitPane inserts a new pane beside the target pane in the requested
// direction. Splitting horizontally inside an existing horizontal split keeps
// that row intact instead of reorienting unrelated panes.
export const splitPane = (
    layout: Layout,
    sourcePaneId: string,
    direction: SplitDirection,
    fileToOpen?: string,
): Layout => {
    if (layout.panes.length >= MAX_PANES) return layout;

    const sourcePane = layout.panes.find((pane) => pane.id === sourcePaneId);
    if (!sourcePane) return layout;

    const fileForNewPane = fileToOpen ?? sourcePane.activeFile ?? undefined;
    // Splitting an empty pane has no visible document to duplicate, so opening
    // the requested file in place is less surprising than creating a second empty
    // editor next to it.
    if (!fileForNewPane) return layout;

    if (sourcePane.openTabs.length === 0) {
        return openFileInPane(layout, sourcePaneId, fileForNewPane);
    }

    const newPane = createPane(fileForNewPane);
    const inserted = insertPaneIntoTree(
        layout.root,
        sourcePaneId,
        direction,
        newPane.id,
    );
    if (!inserted.changed) return layout;

    // Re-derive flat pane order from the tree after insertion. Tab bars, next
    // pane commands, and active pane fallback all assume this array follows
    // visual order, so skipping this step would make navigation disagree with
    // what the user sees on screen.
    const panes = orderPanesByTree([...layout.panes, newPane], inserted.root);
    // A new split must be visible immediately, so leave any maximized pane view
    // instead of hiding the pane that was just created.
    return {
        ...layout,
        panes,
        activePaneId: newPane.id,
        root: inserted.root,
        maximizedPaneId: null,
    };
};

// closePane removes a pane from the layout tree and collapses splits that no
// longer have more than one child. Closing the last pane clears its contents
// instead of leaving the workbench without an editor region.
export const closePane = (layout: Layout, paneId: string): Layout => {
    if (!layout.panes.some((pane) => pane.id === paneId)) return layout;

    if (layout.panes.length <= 1) {
        return {
            ...layout,
            panes: layout.panes.map((pane) =>
                pane.id === paneId
                    ? {
                          ...pane,
                          openTabs: [],
                          activeFile: null,
                          dirtyFiles: {},
                          pinnedTabs: [],
                      }
                    : pane,
            ),
            root: createPaneNode(paneId),
            maximizedPaneId: null,
        };
    }

    const previousOrder = flattenPaneIds(layout.root);
    const closedIndex = previousOrder.indexOf(paneId);
    const newRoot = removePaneFromTree(layout.root, paneId);
    // The root can only become null if the removed pane was the last leaf. This
    // branch already handled that above, so a null result means the tree and pane
    // list were out of sync and leaving the layout untouched is safer.
    if (!newRoot) return layout;

    const newPanes = layout.panes.filter((pane) => pane.id !== paneId);
    let newActivePaneId = layout.activePaneId;
    if (layout.activePaneId === paneId) {
        // Focus moves to the pane that slid into the closed pane's visual slot,
        // falling back to the previous pane when the last pane was closed. Using
        // tree order rather than array index matters for nested horizontal and
        // vertical splits where the next index is not always visually adjacent.
        const remainingOrder = previousOrder.filter((id) => id !== paneId);
        const nextIndex = Math.min(
            Math.max(closedIndex, 0),
            remainingOrder.length - 1,
        );
        newActivePaneId =
            remainingOrder[nextIndex] ??
            newPanes[newPanes.length - 1]?.id ??
            paneId;
    }

    return {
        ...layout,
        panes: orderPanesByTree(newPanes, newRoot),
        activePaneId: newActivePaneId,
        root: newRoot,
        maximizedPaneId:
            layout.maximizedPaneId === paneId ? null : layout.maximizedPaneId,
    };
};

// setSplitSizes stores divider drag results on the split node itself so the
// workspace session restores the exact side by side proportions on reload.
export const setSplitSizes = (
    layout: Layout,
    splitId: string,
    sizes: number[],
): Layout => {
    const result = updateSplitSizesInTree(layout.root, splitId, sizes);
    // No-op commits must preserve layout identity so React can skip reconciling
    // every pane when a keyboard nudge hit the minimum size guard.
    if (!result.changed) return layout;
    return { ...layout, root: result.node };
};

// toggleMaximizedPane expands one pane over the editor area without deleting
// the surrounding split tree. The layout stays intact so the next toggle
// restores the exact previous arrangement.
export const toggleMaximizedPane = (layout: Layout, paneId: string): Layout => {
    if (!layout.panes.some((pane) => pane.id === paneId)) return layout;
    // Maximizing a single pane is intentionally a no-op. It would hide the tab
    // strip affordance while showing the same geometry, which only adds state to
    // persist and restore without changing what the user sees.
    if (layout.panes.length <= 1) return layout;

    if (layout.maximizedPaneId === paneId) {
        return { ...layout, maximizedPaneId: null };
    }
    return { ...layout, activePaneId: paneId, maximizedPaneId: paneId };
};

// openFileInPane opens a file in a specific pane.
// Adds to tabs if not already open, sets as active.
export const openFileInPane = (
    layout: Layout,
    paneId: string,
    filePath: string,
): Layout => {
    const targetPane = layout.panes.find((pane) => pane.id === paneId);
    if (
        targetPane?.activeFile === filePath &&
        targetPane.openTabs.includes(filePath) &&
        layout.activePaneId === paneId
    ) {
        // Selecting the file that is already active should be a real no-op. If I
        // return a freshly cloned layout here, React still walks the editor tree and
        // Monaco can briefly redraw, which looks like the editor flashed even
        // though the user did not ask to change files.
        return layout;
    }

    return {
        ...layout,
        activePaneId: paneId,
        panes: layout.panes.map((pane) => {
            if (pane.id !== paneId) return pane;
            const openTabs = pane.openTabs.includes(filePath)
                ? pane.openTabs
                : [...pane.openTabs, filePath];
            return { ...pane, openTabs, activeFile: filePath };
        }),
    };
};

// closeTabInPane removes a tab from a pane.
// If it was the active tab, focuses the nearest remaining tab.
// If no tabs remain, leaves the pane empty rather than closing it.
// Only closes the pane if there are multiple panes, a single pane
// always stays open even when empty.
export const closeTabInPane = (
    layout: Layout,
    paneId: string,
    filePath: string,
): Layout => {
    const pane = layout.panes.find((pane) => pane.id === paneId);
    if (!pane) return layout;

    const index = pane.openTabs.indexOf(filePath);
    const newTabs = pane.openTabs.filter((tab) => tab !== filePath);

    // if no tabs remain close the pane entirely.
    // closePane handles the last pane case by resetting to empty instead of removing it.
    if (newTabs.length === 0) {
        return closePane(layout, paneId);
    }

    let newActiveFile = pane.activeFile;
    if (pane.activeFile === filePath) {
        const nextIndex = Math.max(0, index - 1);
        newActiveFile = newTabs[nextIndex];
    }

    return {
        ...layout,
        panes: layout.panes.map((p) => {
            if (p.id !== paneId) return p;
            const newDirty = { ...p.dirtyFiles };
            delete newDirty[filePath];
            return {
                ...p,
                openTabs: newTabs,
                activeFile: newActiveFile,
                dirtyFiles: newDirty,
                pinnedTabs: (p.pinnedTabs ?? []).filter(
                    (tab) => tab !== filePath,
                ),
            };
        }),
    };
};

// reorderTabsInPane updates tab order after a drag reorder
export function reorderTabsInPane(
    layout: Layout,
    paneId: string,
    newTabs: string[],
): Layout {
    return {
        ...layout,
        panes: layout.panes.map((p) =>
            p.id === paneId
                ? {
                      ...p,
                      openTabs: newTabs,
                      pinnedTabs: (p.pinnedTabs ?? []).filter((tab) =>
                          newTabs.includes(tab),
                      ),
                  }
                : p,
        ),
    };
}

// setActivePaneFile sets the active file in a pane and makes it the active pane
export function setActivePaneFile(
    layout: Layout,
    paneId: string,
    filePath: string,
): Layout {
    return {
        ...layout,
        activePaneId: paneId,
        panes: layout.panes.map((p) =>
            p.id === paneId ? { ...p, activeFile: filePath } : p,
        ),
    };
}

// setDirtyInPane updates dirty state for a file in a pane
export function setDirtyInPane(
    layout: Layout,
    paneId: string,
    filePath: string,
    dirty: boolean,
): Layout {
    return {
        ...layout,
        panes: layout.panes.map((p) => {
            if (p.id !== paneId) return p;
            const dirtyFiles = { ...p.dirtyFiles, [filePath]: dirty };
            return { ...p, dirtyFiles };
        }),
    };
}

// moveTabBetweenPanes moves a tab from one pane to another.
// If the source pane has no tabs left after the move, it gets closed.
export const moveTabBetweenPanes = (
    layout: Layout,
    sourcePaneId: string,
    targetPaneId: string,
    filePath: string,
): Layout => {
    if (sourcePaneId === targetPaneId) return layout;

    let newLayout = closeTabInPane(layout, sourcePaneId, filePath);
    newLayout = openFileInPane(newLayout, targetPaneId, filePath);
    return { ...newLayout, activePaneId: targetPaneId };
};

// moveTabToSplit creates a new pane beside the target pane and puts the
// dragged tab there. Moving within the source pane keeps the original tab so
// dragging to an edge behaves like duplicating the file into a split.
export const moveTabToSplit = (
    layout: Layout,
    sourcePaneId: string,
    targetPaneId: string,
    direction: SplitDirection,
    filePath: string,
): Layout => {
    if (sourcePaneId === targetPaneId) {
        return splitPane(layout, targetPaneId, direction, filePath);
    }
    if (layout.panes.length >= MAX_PANES) {
        return moveTabBetweenPanes(
            layout,
            sourcePaneId,
            targetPaneId,
            filePath,
        );
    }

    const splitLayout = splitPane(layout, targetPaneId, direction, filePath);
    if (splitLayout === layout) return layout;

    // Split first so the target pane still exists while the new pane is placed.
    // Removing the dragged tab afterwards closes the source pane only when that
    // tab was its last one, matching normal cross-pane movement. Doing it in the
    // other order would delete the source pane before the new tree insertion has
    // a stable target id.
    return closeTabInPane(splitLayout, sourcePaneId, filePath);
};

// moveTabToNextPane moves a tab to the next pane in visual order and wraps
// around. A single-pane layout has nowhere to move the tab, so it is a no-op.
export const moveTabToNextPane = (
    layout: Layout,
    sourcePaneId: string,
    filePath: string,
): Layout => {
    const paneIds = flattenPaneIds(layout.root);
    if (paneIds.length <= 1) return layout;
    const sourceIndex = paneIds.indexOf(sourcePaneId);
    if (sourceIndex < 0) return layout;
    const targetPaneId = paneIds[(sourceIndex + 1) % paneIds.length];
    return moveTabBetweenPanes(layout, sourcePaneId, targetPaneId, filePath);
};

function getComparableTabPath(tabPath: string) {
    return getTabFilePath(tabPath);
}

function isSamePathOrChild(filePath: string, parentPath: string) {
    return filePath === parentPath || filePath.startsWith(`${parentPath}/`);
}

function replacePathPrefix(tabPath: string, oldPath: string, newPath: string) {
    const isHtmlPreviewTab = isHtmlPreviewTabPath(tabPath);
    const isMarkdownPreviewTab = isMarkdownPreviewTabPath(tabPath);
    if (isWelcomeTabPath(tabPath)) return tabPath;

    const filePath = getComparableTabPath(tabPath);

    if (filePath === oldPath) {
        if (isHtmlPreviewTab) return createHtmlPreviewTabPath(newPath);
        if (isMarkdownPreviewTab) return createMarkdownPreviewTabPath(newPath);
        return newPath;
    }
    if (!filePath.startsWith(`${oldPath}/`)) return tabPath;

    const replacedPath = `${newPath}${filePath.slice(oldPath.length)}`;
    // Preview tabs store a wrapped source path so the real editor tab and the
    // preview tab can coexist. When a file/folder is renamed, the wrapper has to
    // be rebuilt around the new underlying path; otherwise the preview would keep
    // pointing at the deleted name even though normal source tabs moved forward.
    if (isHtmlPreviewTab) return createHtmlPreviewTabPath(replacedPath);
    if (isMarkdownPreviewTab) return createMarkdownPreviewTabPath(replacedPath);
    return replacedPath;
}

// removePathFromLayout keeps editor state honest after a file or folder is
// deleted outside the tab bar. Without this, the explorer can remove an entry
// while panes still point at paths the backend can no longer read.
export function removePathFromLayout(
    layout: Layout,
    removedPath: string,
): Layout {
    return {
        ...layout,
        panes: layout.panes.map((pane) => {
            const openTabs = pane.openTabs.filter(
                (tab) =>
                    !isSamePathOrChild(getComparableTabPath(tab), removedPath),
            );
            const dirtyFiles = Object.fromEntries(
                Object.entries(pane.dirtyFiles).filter(
                    ([path]) =>
                        !isSamePathOrChild(
                            getComparableTabPath(path),
                            removedPath,
                        ),
                ),
            );

            return {
                ...pane,
                openTabs,
                activeFile:
                    pane.activeFile && openTabs.includes(pane.activeFile)
                        ? pane.activeFile
                        : (openTabs.at(-1) ?? null),
                dirtyFiles,
                pinnedTabs: (pane.pinnedTabs ?? []).filter(
                    (tab) =>
                        !isSamePathOrChild(
                            getComparableTabPath(tab),
                            removedPath,
                        ),
                ),
            };
        }),
    };
}

// replacePathInLayout updates every tab that points at a renamed or moved path.
// It handles both a single file rename and a folder rename/move by replacing
// the matching path prefix, so open children continue to point at real files.
export function replacePathInLayout(
    layout: Layout,
    oldPath: string,
    newPath: string,
): Layout {
    return {
        ...layout,
        panes: layout.panes.map((pane) => {
            const openTabs = Array.from(
                new Set(
                    pane.openTabs.map((tab) =>
                        replacePathPrefix(tab, oldPath, newPath),
                    ),
                ),
            );
            const dirtyFiles = Object.fromEntries(
                Object.entries(pane.dirtyFiles).map(([path, dirty]) => [
                    replacePathPrefix(path, oldPath, newPath),
                    dirty,
                ]),
            );
            const activeFile = pane.activeFile
                ? replacePathPrefix(pane.activeFile, oldPath, newPath)
                : null;

            return {
                ...pane,
                openTabs,
                activeFile,
                dirtyFiles,
                pinnedTabs: Array.from(
                    new Set(
                        (pane.pinnedTabs ?? []).map((tab) =>
                            replacePathPrefix(tab, oldPath, newPath),
                        ),
                    ),
                ).filter((tab) => openTabs.includes(tab)),
            };
        }),
    };
}

export function setPinnedInPane(
    layout: Layout,
    paneId: string,
    filePath: string,
    pinned: boolean,
): Layout {
    return {
        ...layout,
        panes: layout.panes.map((pane) => {
            if (pane.id !== paneId) return pane;
            const currentPinnedTabs = pane.pinnedTabs ?? [];
            const pinnedTabs = pinned
                ? Array.from(new Set([...currentPinnedTabs, filePath]))
                : currentPinnedTabs.filter((tab) => tab !== filePath);
            const unpinnedTabs = pane.openTabs.filter(
                (tab) => !pinnedTabs.includes(tab),
            );

            return {
                ...pane,
                pinnedTabs,
                openTabs: [...pinnedTabs, ...unpinnedTabs],
            };
        }),
    };
}
