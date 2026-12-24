/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import {
    openFileInPane,
    splitPane,
    toggleMaximizedPane,
} from "../../../../../renderer/features/editor/lib/layout/manager/layoutManager";
import type {
    Layout,
    SplitDirection,
} from "../../../../../renderer/features/editor/lib/layout/types";
import type { EditorNavigationTarget } from "../../../../../renderer/features/editor/lib/layout/navigation/navigation";
import { createHtmlPreviewTabPath } from "@axon-builtin-html-preview/lib/htmlPreviewTabs";
import { createExtensionWebviewTabPath } from "@axon-editor/workbench/contrib/extensions/webview/lib/extensionWebviewTabs";
import {
    createExtensionPreviewTabPath,
    getExtensionPreviewTabLabel,
} from "@axon-editor/workbench/contrib/extensions/preview/model/previewTab";
import { registerExtensionPreviewRequest } from "@axon-editor/workbench/contrib/extensions/preview/model/previewRequests";
import type { WorkspaceSearchResult } from "../../../../../renderer/shared/lib/backend/api";
import { AXON_OPEN_CODE_SNAPSHOT_EVENT } from "@axon-builtin-code-snapshot/lib/codeSnapshotTabs";
import type {
    AppendOutput,
    RequireTrustedWorkspace,
    StateSetter,
} from "../../../types/application";

interface EditorSurfaceHandlersOptions {
    appendOutput: AppendOutput;
    folderPath: string | null;
    handleOpenNavigationTarget: (
        target: Omit<EditorNavigationTarget, "id">,
    ) => void;
    requireTrustedWorkspace: RequireTrustedWorkspace;
    setBottomPanelOpen: StateSetter<boolean>;
    setLayout: StateSetter<Layout>;
    setTerminalCreateNonce: StateSetter<number>;
    setTerminalCreateWorkingDirectory: StateSetter<string | null>;
    setTerminalOpen: StateSetter<boolean>;
}

export function useEditorSurfaceHandlers({
    appendOutput,
    folderPath,
    handleOpenNavigationTarget,
    requireTrustedWorkspace,
    setBottomPanelOpen,
    setLayout,
    setTerminalCreateNonce,
    setTerminalCreateWorkingDirectory,
    setTerminalOpen,
}: EditorSurfaceHandlersOptions) {
    useEffect(() => {
        const openSnapshotTab = (event: Event) => {
            const snapshotEvent = event as CustomEvent<{ tabPath?: string }>;
            const tabPath = snapshotEvent.detail?.tabPath;
            if (!tabPath) return;

            // Snapshot design needs the full editor height. Closing bottom surfaces
            // here prevents the new tab from inheriting a cramped terminal layout.
            setTerminalOpen(false);
            setBottomPanelOpen(false);
            setLayout((current) =>
                openFileInPane(current, current.activePaneId, tabPath),
            );
        };

        window.addEventListener(AXON_OPEN_CODE_SNAPSHOT_EVENT, openSnapshotTab);
        return () =>
            window.removeEventListener(
                AXON_OPEN_CODE_SNAPSHOT_EVENT,
                openSnapshotTab,
            );
    }, [setBottomPanelOpen, setLayout, setTerminalOpen]);

    useEffect(() => {
        const cleanup = window.axon.onExtensionPreviewOpen((event) => {
            const { previewId, request, requestId } = event;
            // File-backed previews go through the same workspace trust gate as HTML
            // preview. Markdown content supplied by the extension is host-sanitized
            // and can still open before a workspace exists.
            const needsWorkspaceTrust =
                request.kind !== "markdown" || Boolean(request.filePath);
            if (needsWorkspaceTrust && !requireTrustedWorkspace("Previews")) {
                // Main is awaiting this result before resolving previews.open, so every
                // early return has to acknowledge the failure explicitly.
                window.axon.reportExtensionPreviewOpenResult(requestId, {
                    ok: false,
                    message:
                        "Previews are disabled until this workspace is trusted.",
                });
                return;
            }

            // Register the payload before opening the tab so the first render of the
            // host component already has the request in memory.
            registerExtensionPreviewRequest(previewId, request);
            const tabPath = createExtensionPreviewTabPath(
                previewId,
                getExtensionPreviewTabLabel(request),
            );
            // Preview is an editor surface and needs full height, matching how HTML
            // preview and code snapshots close the bottom surfaces before opening.
            setTerminalOpen(false);
            setBottomPanelOpen(false);
            setLayout((current) =>
                openFileInPane(current, current.activePaneId, tabPath),
            );
            window.axon.reportExtensionPreviewOpenResult(requestId, {
                ok: true,
                message: `Opened ${request.kind} preview.`,
                previewId,
            });
        });
        return cleanup;
    }, [
        requireTrustedWorkspace,
        setBottomPanelOpen,
        setLayout,
        setTerminalOpen,
    ]);

    const handleOpenHtmlPreview = (filePath: string) => {
        if (!requireTrustedWorkspace("HTML preview")) return;

        // Preview is an editor surface and should receive the full available height.
        // Browser console messages are routed into Axon's Output tab, so neither the
        // terminal nor the bottom panel needs to remain open beside the preview.
        setTerminalOpen(false);
        setBottomPanelOpen(false);

        // HTML previews are represented as their own tab identity because a source
        // document and its rendered browser view are different editor surfaces.
        // Reusing the raw file path would make the preview fight with the Monaco
        // editor tab, while this wrapped path lets normal tab actions still move,
        // close, and persist the preview like every other pane tab.
        setLayout((prev) =>
            openFileInPane(
                prev,
                prev.activePaneId,
                createHtmlPreviewTabPath(filePath),
            ),
        );
    };

    const handleOpenExtensionWebview = (extensionId: string) => {
        if (!extensionId) return;

        // Extension webviews get the full editor height just like HTML previews.
        // The hosted page is a browser surface, not a workspace document, so the
        // wrapped tab identity keeps it separate from any file tabs while still
        // letting it move, close, and persist like every other pane tab.
        setTerminalOpen(false);
        setBottomPanelOpen(false);
        setLayout((prev) =>
            openFileInPane(
                prev,
                prev.activePaneId,
                createExtensionWebviewTabPath(extensionId),
            ),
        );
    };

    const handleWorkspaceSearchResult = (
        result: WorkspaceSearchResult,
        query: string,
    ) => {
        handleOpenNavigationTarget({
            path: result.path,
            line: result.line,
            column: result.column,
            length: Math.max(1, query.trim().length),
        });
    };

    // Both handlers are forwarded into the command runner, which memoizes its
    // dispatcher by callback identity. Wrapping them keeps unrelated workbench
    // re-renders from tearing down the native menu command subscription.
    const handleSplit = useCallback(
        (direction: SplitDirection, filePath?: string) => {
            setLayout((prev) =>
                splitPane(prev, prev.activePaneId, direction, filePath),
            );
        },
        [setLayout],
    );

    // Maximizing is intentionally scoped to the active pane here. Tab context
    // actions can target any pane directly, while commands and shortcuts only
    // know about the currently focused editor.
    const handleTogglePaneMaximize = useCallback(() => {
        setLayout((prev) => toggleMaximizedPane(prev, prev.activePaneId));
    }, [setLayout]);

    const handleNewTerminal = () => {
        if (!requireTrustedWorkspace("Terminal")) return;

        setTerminalCreateWorkingDirectory(null);
        setBottomPanelOpen(false);
        setTerminalOpen(true);
        setTerminalCreateNonce((nonce: number) => nonce + 1);
        appendOutput("terminal", "Created terminal tab.");
    };

    const handleOpenTabInTerminal = (filePath: string) => {
        if (!requireTrustedWorkspace("Terminal")) return;

        const separatorIndex = Math.max(
            filePath.lastIndexOf("/"),
            filePath.lastIndexOf("\\"),
        );
        const parentPath =
            separatorIndex > 0 ? filePath.slice(0, separatorIndex) : folderPath;

        setTerminalCreateWorkingDirectory(parentPath);
        setBottomPanelOpen(false);
        setTerminalOpen(true);
        setTerminalCreateNonce((nonce: number) => nonce + 1);
        appendOutput(
            "terminal",
            `Opening terminal at ${parentPath ?? "workspace"}.`,
        );
    };

    const handleOpenPathInTerminal = (path: string) => {
        if (!requireTrustedWorkspace("Terminal")) return;

        setTerminalCreateWorkingDirectory(path);
        setBottomPanelOpen(false);
        setTerminalOpen(true);
        setTerminalCreateNonce((nonce: number) => nonce + 1);
        appendOutput("terminal", `Opening terminal at ${path}.`);
    };

    return {
        handleNewTerminal,
        handleOpenExtensionWebview,
        handleOpenHtmlPreview,
        handleOpenPathInTerminal,
        handleOpenTabInTerminal,
        handleSplit,
        handleTogglePaneMaximize,
        handleWorkspaceSearchResult,
    };
}
