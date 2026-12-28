/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import {
    getTree,
    readFile,
    searchWorkspace,
    writeFile,
} from "@axon-editor/renderer/shared/lib/backend/api";
import type {
    WorkspaceApiHostRequest,
    WorkspaceApiHostResult,
} from "@axon-editor/shared/workspace/extensionApi/workspaceApi";
import {
    buildWorkspaceRootInfos,
    buildWorkspaceRootInputs,
    findWorkspaceRootForPath,
    getActiveWorkspaceRootInfo,
    normalizeFolderChangeEvent,
    resolveWorkspacePath,
    resolveWorkspaceRootRequest,
    workspaceRelativePath,
    type WorkspaceRootInput,
} from "../model/workspaceApiModel";

interface UseWorkspaceApiHostOptions {
    activeRootId: string | null;
    folderPath: string | null;
    workspaceRoots: WorkspaceRootInput[];
    workspaceTrusted: boolean;
}

const ELECTRON_INVOKE_PREFIX =
    /^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/;

const formatWorkspaceError = (error: unknown, fallback: string) => {
    const message = error instanceof Error ? error.message : fallback;
    return message.replace(ELECTRON_INVOKE_PREFIX, "");
};

export const useWorkspaceApiHost = ({
    activeRootId,
    folderPath,
    workspaceRoots,
    workspaceTrusted,
}: UseWorkspaceApiHostOptions) => {
    const handleRequest = useCallback(
        async (request: WorkspaceApiHostRequest) => {
            const respond = (result: WorkspaceApiHostResult) => {
                // Main keeps the extension promise pending until this acknowledgement
                // arrives, so validation failures and thrown workspace errors both
                // have to report an explicit result.
                window.axon.reportWorkspaceApiResult(request.requestId, result);
            };

            const rootInputs = buildWorkspaceRootInputs(
                workspaceRoots,
                folderPath,
                workspaceTrusted,
            );
            const rootInfos = buildWorkspaceRootInfos(
                rootInputs,
                activeRootId,
                folderPath,
            );
            const activeRoot = getActiveWorkspaceRootInfo(
                rootInfos,
                activeRootId,
                folderPath,
            );

            if (request.operation === "getRoots") {
                respond({
                    ok: true,
                    message: "Listed workspace roots.",
                    roots: rootInfos,
                });
                return;
            }

            if (request.operation === "getActiveRoot") {
                respond({
                    ok: true,
                    message: activeRoot
                        ? "Active workspace root."
                        : "No active workspace root.",
                    root: activeRoot,
                });
                return;
            }

            const requireWorkspaceAccess = () => {
                if (!folderPath || rootInputs.length === 0) {
                    respond({
                        ok: false,
                        message:
                            "Open a workspace before accessing workspace files.",
                    });
                    return false;
                }
                if (!workspaceTrusted) {
                    respond({
                        ok: false,
                        message:
                            "Workspace access is disabled until this workspace is trusted.",
                    });
                    return false;
                }
                return true;
            };

            if (request.operation === "readDirectory") {
                if (!requireWorkspaceAccess()) return;
                const resolved = resolveWorkspacePath(
                    request.request.path,
                    activeRoot,
                );
                if (!resolved.ok) {
                    respond({ ok: false, message: resolved.message });
                    return;
                }
                const targetRoot = findWorkspaceRootForPath(
                    resolved.path,
                    rootInputs,
                );
                if (!targetRoot) {
                    respond({
                        ok: false,
                        message: "Path is outside the approved workspaces.",
                    });
                    return;
                }
                try {
                    const tree = await getTree(resolved.path, targetRoot.path);
                    if (!tree.is_dir) {
                        respond({
                            ok: false,
                            message: `${tree.path} is not a directory.`,
                        });
                        return;
                    }
                    const entries = (tree.children ?? []).map((child) => ({
                        name: child.name,
                        path: child.path,
                        relativePath: workspaceRelativePath(
                            child.path,
                            targetRoot.path,
                        ),
                        kind: child.is_dir
                            ? ("directory" as const)
                            : ("file" as const),
                    }));
                    respond({
                        ok: true,
                        message: `Listed ${entries.length} entries.`,
                        path: tree.path,
                        entries,
                    });
                } catch (error) {
                    respond({
                        ok: false,
                        message: formatWorkspaceError(
                            error,
                            "Failed to read workspace directory.",
                        ),
                    });
                }
                return;
            }

            if (request.operation === "readFile") {
                if (!requireWorkspaceAccess()) return;
                const resolved = resolveWorkspacePath(
                    request.request.path,
                    activeRoot,
                );
                if (!resolved.ok) {
                    respond({ ok: false, message: resolved.message });
                    return;
                }
                const targetRoot = findWorkspaceRootForPath(
                    resolved.path,
                    rootInputs,
                );
                if (!targetRoot) {
                    respond({
                        ok: false,
                        message: "Path is outside the approved workspaces.",
                    });
                    return;
                }
                try {
                    const file = await readFile(
                        resolved.path,
                        targetRoot.path,
                    );
                    respond({
                        ok: true,
                        message: `Read ${file.path}.`,
                        file: {
                            path: file.path,
                            relativePath: workspaceRelativePath(
                                file.path,
                                targetRoot.path,
                            ),
                            content: file.content,
                            readOnly: file.readOnly,
                            external: file.external,
                        },
                    });
                } catch (error) {
                    respond({
                        ok: false,
                        message: formatWorkspaceError(
                            error,
                            "Failed to read workspace file.",
                        ),
                    });
                }
                return;
            }

            if (request.operation === "writeFile") {
                if (!requireWorkspaceAccess()) return;
                const resolved = resolveWorkspacePath(
                    request.request.path,
                    activeRoot,
                );
                if (!resolved.ok) {
                    respond({ ok: false, message: resolved.message });
                    return;
                }
                const targetRoot = findWorkspaceRootForPath(
                    resolved.path,
                    rootInputs,
                );
                if (!targetRoot) {
                    respond({
                        ok: false,
                        message: "Path is outside the approved workspaces.",
                    });
                    return;
                }
                try {
                    await writeFile(
                        resolved.path,
                        request.request.content,
                        targetRoot.path,
                    );
                    respond({
                        ok: true,
                        message: `Wrote ${resolved.path}.`,
                        path: resolved.path,
                    });
                } catch (error) {
                    respond({
                        ok: false,
                        message: formatWorkspaceError(
                            error,
                            "Failed to write workspace file.",
                        ),
                    });
                }
                return;
            }

            if (request.operation === "search") {
                if (!requireWorkspaceAccess()) return;
                const root = resolveWorkspaceRootRequest(
                    request.request.rootPath,
                    activeRoot,
                    rootInputs,
                );
                if (!root.ok) {
                    respond({ ok: false, message: root.message });
                    return;
                }
                try {
                    const matches = await searchWorkspace(
                        root.root.path,
                        request.request.query,
                    );
                    respond({
                        ok: true,
                        message: `Found ${matches.length} matches.`,
                        matches: matches.map((match) => ({
                            path: match.path,
                            relativePath: workspaceRelativePath(
                                match.path,
                                root.root.path,
                            ),
                            line: match.line,
                            column: match.column,
                            preview: match.preview,
                        })),
                    });
                } catch (error) {
                    respond({
                        ok: false,
                        message: formatWorkspaceError(
                            error,
                            "Failed to search workspace.",
                        ),
                        matches: [],
                    });
                }
                return;
            }

            if (!requireWorkspaceAccess()) return;
            const root = resolveWorkspaceRootRequest(
                request.request.rootPath,
                activeRoot,
                rootInputs,
            );
            if (!root.ok) {
                respond({ ok: false, message: root.message });
                return;
            }
            try {
                const summary = await window.axon.getWorkspaceIndex(
                    root.root.path,
                );
                if (!summary) {
                    respond({
                        ok: false,
                        message: "No workspace index is available.",
                    });
                    return;
                }
                respond({
                    ok: true,
                    message: "Loaded workspace index.",
                    index: {
                        workspacePath: summary.workspacePath,
                        generatedAt: summary.generatedAt,
                        indexedFileCount: summary.indexedFileCount,
                        folderCount: summary.folderCount,
                        truncated: summary.truncated,
                        languageCounts: { ...summary.languageCounts },
                        files: summary.files.map((file) => ({ ...file })),
                    },
                });
            } catch (error) {
                respond({
                    ok: false,
                    message: formatWorkspaceError(
                        error,
                        "Failed to load workspace index.",
                    ),
                });
            }
        },
        [activeRootId, folderPath, workspaceRoots, workspaceTrusted],
    );

    useEffect(() => {
        const cleanup = window.axon.onWorkspaceApiRequest((request) => {
            // Keep the IPC listener synchronous while async directory reads,
            // searches, and index loads report their acknowledgement later.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);

    useEffect(() => {
        if (!folderPath || !workspaceTrusted) return;
        if (
            typeof window.axon.onFolderChanged !== "function" ||
            typeof window.axon.reportWorkspaceApiFileChange !== "function"
        ) {
            return;
        }
        return window.axon.onFolderChanged((event) => {
            const normalized = normalizeFolderChangeEvent(event, folderPath);
            // Watcher bursts with no usable path should not wake extension
            // listeners, especially when a workspace switch tears down the old
            // watcher while events are still in flight.
            if (!normalized) return;
            window.axon.reportWorkspaceApiFileChange(normalized);
        });
    }, [folderPath, workspaceTrusted]);
};
