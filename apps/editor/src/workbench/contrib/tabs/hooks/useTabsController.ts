/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    useCallback,
    useEffect,
    type Dispatch,
    type SetStateAction,
} from "react";
import {
    closeTabInPane,
    openFileInPane,
} from "@axon-editor/renderer/features/editor/lib/layout/manager/layoutManager";
import type { Layout } from "@axon-editor/renderer/features/editor/lib/layout/types";
import type { EditorNavigationTarget } from "@axon-editor/renderer/features/editor/lib/layout/navigation/navigation";
import { releaseGitCommitDiffTab } from "@axon-builtin-git/git/lib/gitGraphTab";
import {
    isVirtualTabUri,
    resolveTabPath,
} from "@axon-editor/shared/tabs/paths";
import type {
    TabsHostRequest,
    TabsHostResult,
} from "@axon-editor/shared/tabs/tabs";
import { findPaneForTab, getTabInfo, listTabInfos } from "../model/tabInfo";

interface UseTabsControllerOptions {
    appendOutput: (
        source: string,
        message: string,
        level?: "info" | "success" | "warning" | "error",
    ) => void;
    folderPath: string | null;
    handleOpenNavigationTarget: (
        target: Omit<EditorNavigationTarget, "id">,
    ) => void;
    layout: Layout;
    requireTrustedWorkspace: (feature: string) => boolean;
    saveFileFromModel: (
        filePath: string,
        options?: { announce?: boolean },
    ) => Promise<boolean>;
    setLayout: Dispatch<SetStateAction<Layout>>;
}

export const useTabsController = ({
    appendOutput,
    folderPath,
    handleOpenNavigationTarget,
    layout,
    requireTrustedWorkspace,
    saveFileFromModel,
    setLayout,
}: UseTabsControllerOptions) => {
    const requestCloseTab = useCallback(
        async (paneId: string, filePath: string) => {
            const pane = layout.panes.find(
                (candidate) => candidate.id === paneId,
            );
            const isDirty = pane?.dirtyFiles[filePath] === true;
            if (isDirty) {
                // This is intentionally a close-time guard instead of a tab-button-only
                // guard. Tabs can close from the keyboard, command palette, context
                // menu, extension API, or pane logic, so every path has to pass through
                // the same decision.
                const shouldSave = window.confirm(
                    `Save changes to ${filePath.split(/[\\/]/).pop() ?? filePath} before closing?\n\nOK saves. Cancel closes without saving.`,
                );
                if (shouldSave) {
                    try {
                        const saved = await saveFileFromModel(filePath);
                        if (!saved) {
                            appendOutput(
                                "file",
                                "Could not find editor buffer to save.",
                                "error",
                            );
                            return false;
                        }
                    } catch (err) {
                        console.error("failed to save before close:", err);
                        appendOutput(
                            "file",
                            "Failed to save before closing.",
                            "error",
                        );
                        return false;
                    }
                }
            }
            setLayout((prev) => {
                const next = closeTabInPane(prev, paneId, filePath);
                const tabStillOpen = next.panes.some((candidate) =>
                    candidate.openTabs.includes(filePath),
                );
                // Release in-memory Git diff payloads only after the last pane stops
                // referencing the tab, matching the existing close flow.
                if (!tabStillOpen) releaseGitCommitDiffTab(filePath);
                return next;
            });
            return true;
        },
        [appendOutput, layout.panes, saveFileFromModel, setLayout],
    );

    const handleCloseActiveTab = useCallback(() => {
        const activePane = layout.panes.find(
            (candidate) => candidate.id === layout.activePaneId,
        );
        const activeFile = activePane?.activeFile;
        if (!activeFile) return;
        // Existing UI callers only need to trigger close, so the boolean result is
        // intentionally ignored here while extension callers await it.
        void requestCloseTab(layout.activePaneId, activeFile);
    }, [layout.activePaneId, layout.panes, requestCloseTab]);

    const handleHostRequest = useCallback(
        async (request: TabsHostRequest) => {
            const respond = (result: TabsHostResult) => {
                // Every branch must acknowledge the request because main is holding the
                // extension call open until this response arrives.
                window.axon.reportTabsHostResult(request.requestId, result);
            };

            if (request.operation === "openFile") {
                if (!folderPath) {
                    respond({
                        ok: false,
                        message: "Open a workspace before opening tabs.",
                    });
                    return;
                }
                if (isVirtualTabUri(request.request.path)) {
                    respond({
                        ok: false,
                        message:
                            "openFile accepts workspace file paths, not virtual tab paths.",
                    });
                    return;
                }
                if (!requireTrustedWorkspace("Tabs")) {
                    respond({
                        ok: false,
                        message:
                            "Tabs are disabled until this workspace is trusted.",
                    });
                    return;
                }

                const resolvedPath = resolveTabPath(
                    request.request.path,
                    folderPath,
                );
                const existingPane = findPaneForTab(layout, resolvedPath);
                const targetPaneId = existingPane?.id ?? layout.activePaneId;
                const nextLayout = openFileInPane(
                    layout,
                    targetPaneId,
                    resolvedPath,
                );
                if (
                    request.request.line !== undefined ||
                    request.request.column !== undefined
                ) {
                    // Reuse the shell navigation path when a line or column is supplied
                    // so cursor reveal state stays consistent with diagnostics and search.
                    handleOpenNavigationTarget({
                        path: resolvedPath,
                        line: request.request.line ?? 1,
                        column: request.request.column ?? 1,
                    });
                } else {
                    setLayout((current) =>
                        openFileInPane(current, targetPaneId, resolvedPath),
                    );
                }
                respond({
                    ok: true,
                    message: `Opened ${resolvedPath}.`,
                    tab: getTabInfo(nextLayout, resolvedPath) ?? undefined,
                });
                return;
            }

            if (request.operation === "close") {
                const pane = findPaneForTab(layout, request.request.path);
                if (!pane) {
                    respond({
                        ok: false,
                        message: `No open tab matches ${request.request.path}.`,
                    });
                    return;
                }
                const closed = await requestCloseTab(
                    pane.id,
                    request.request.path,
                );
                if (!closed) {
                    respond({
                        ok: false,
                        message: `Could not close ${request.request.path}.`,
                    });
                    return;
                }
                respond({
                    ok: true,
                    message: `Closed ${request.request.path}.`,
                });
                return;
            }

            if (request.operation === "reveal") {
                const pane = findPaneForTab(layout, request.path);
                if (!pane) {
                    respond({
                        ok: false,
                        message: `No open tab matches ${request.path}.`,
                    });
                    return;
                }
                const nextLayout = openFileInPane(
                    layout,
                    pane.id,
                    request.path,
                );
                setLayout((current) =>
                    openFileInPane(current, pane.id, request.path),
                );
                respond({
                    ok: true,
                    message: `Revealed ${request.path}.`,
                    tab: getTabInfo(nextLayout, request.path) ?? undefined,
                });
                return;
            }

            if (request.operation === "list") {
                respond({
                    ok: true,
                    message: "Listed tabs.",
                    tabs: listTabInfos(layout),
                });
                return;
            }

            const activePane = layout.panes.find(
                (pane) => pane.id === layout.activePaneId,
            );
            const activePath = activePane?.activeFile ?? null;
            respond({
                ok: true,
                message: "Active tab.",
                active: activePath ? getTabInfo(layout, activePath) : null,
            });
        },
        [
            folderPath,
            handleOpenNavigationTarget,
            layout,
            requestCloseTab,
            requireTrustedWorkspace,
            setLayout,
        ],
    );

    useEffect(() => {
        const cleanup = window.axon.onTabsHostRequest((request) => {
            // The listener stays synchronous for IPC while the async handler reports
            // the final result after any dirty-tab confirmation or save completes.
            void handleHostRequest(request);
        });
        return cleanup;
    }, [handleHostRequest]);

    return { requestCloseTab, handleCloseActiveTab };
};
