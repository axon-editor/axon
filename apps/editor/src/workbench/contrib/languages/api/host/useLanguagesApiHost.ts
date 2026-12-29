/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import type {
    LanguagesApiHostRequest,
    LanguagesApiHostResult,
} from "@axon-editor/shared/languages/extensionApi/languagesApi";
import {
    resolveLanguagesRoot,
    type LanguagesWorkspaceRoot,
} from "../model/languagesApiModel";

interface UseLanguagesApiHostOptions {
    folderPath: string | null;
    setLanguageToolsOpen: (open: boolean) => void;
    workspaceRoots: LanguagesWorkspaceRoot[];
    workspaceTrusted: boolean;
}

const ELECTRON_INVOKE_PREFIX =
    /^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/;

const formatLanguagesError = (error: unknown, fallback: string) => {
    const message = error instanceof Error ? error.message : fallback;
    return message.replace(ELECTRON_INVOKE_PREFIX, "");
};

export const useLanguagesApiHost = ({
    folderPath,
    setLanguageToolsOpen,
    workspaceRoots,
    workspaceTrusted,
}: UseLanguagesApiHostOptions) => {
    const handleRequest = useCallback(
        async (request: LanguagesApiHostRequest) => {
            const respond = (result: LanguagesApiHostResult) => {
                // Main holds the extension promise open until this request id is
                // acknowledged, so every branch must report a result explicitly.
                window.axon.reportLanguagesApiResult(request.requestId, result);
            };
            const fail = (message: string) => respond({ ok: false, message });

            if (request.operation === "listTools") {
                try {
                    const tools = await window.axon.listManagedLanguageTools();
                    respond({
                        ok: true,
                        message: "Listed language tools.",
                        tools,
                    });
                } catch (error) {
                    fail(
                        formatLanguagesError(
                            error,
                            "Failed to list language tools.",
                        ),
                    );
                }
                return;
            }

            if (request.operation === "openLanguageTools") {
                setLanguageToolsOpen(true);
                respond({
                    ok: true,
                    message: "Opened Language Tools.",
                });
                return;
            }

            if (!folderPath) {
                fail("Open a workspace before using languages.");
                return;
            }
            if (!workspaceTrusted) {
                fail("Languages are disabled until this workspace is trusted.");
                return;
            }
            const resolved = resolveLanguagesRoot(
                request.request.rootPath,
                folderPath,
                workspaceRoots,
            );
            if (!resolved.ok) {
                fail(resolved.message);
                return;
            }

            if (request.operation === "getServers") {
                try {
                    const languageId = request.request.languageId;
                    const servers = languageId
                        ? await window.axon.getWorkspaceLanguageServerStatus(
                              resolved.path,
                              languageId,
                          )
                        : await window.axon.getLanguageServerStatus(
                              resolved.path,
                          );
                    respond({
                        ok: true,
                        message: "Listed language servers.",
                        servers,
                    });
                } catch (error) {
                    fail(
                        formatLanguagesError(
                            error,
                            "Failed to list language servers.",
                        ),
                    );
                }
                return;
            }

            if (request.operation === "start") {
                try {
                    const languageId = request.request.languageId;
                    const result = languageId
                        ? await window.axon.startLanguageServerForLanguage({
                              folderPath: resolved.path,
                              languageId,
                          })
                        : await window.axon.startLanguageServers(
                              resolved.path,
                          );
                    respond({
                        ok: result.ok,
                        message: result.message,
                        servers: result.servers,
                    });
                } catch (error) {
                    fail(
                        formatLanguagesError(
                            error,
                            "Failed to start language servers.",
                        ),
                    );
                }
                return;
            }

            if (request.operation === "stop") {
                try {
                    const result = await window.axon.stopLanguageServers(
                        resolved.path,
                    );
                    respond({
                        ok: result.ok,
                        message: result.message,
                        servers: result.servers,
                    });
                } catch (error) {
                    fail(
                        formatLanguagesError(
                            error,
                            "Failed to stop language servers.",
                        ),
                    );
                }
                return;
            }

            try {
                const result =
                    await window.axon.refreshLanguageServerDiagnostics(
                        resolved.path,
                    );
                respond({
                    ok: result.ok,
                    message: result.message,
                    serverIds: result.serverIds,
                });
            } catch (error) {
                fail(
                    formatLanguagesError(
                        error,
                        "Failed to refresh language diagnostics.",
                    ),
                );
            }
        },
        [
            folderPath,
            setLanguageToolsOpen,
            workspaceRoots,
            workspaceTrusted,
        ],
    );

    useEffect(() => {
        const cleanup = window.axon.onLanguagesApiRequest((request) => {
            // Keep the IPC listener synchronous while server status, lifecycle
            // actions, diagnostics refreshes, and tool listings acknowledge later.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);

    useEffect(() => {
        const cleanupDiagnostics = window.axon.onLanguageServerDiagnostics(
            (event) => {
                window.axon.reportLanguagesApiEvent({
                    event: "diagnostics",
                    payload: {
                        rootPath: event.folderPath,
                        filePath: event.filePath,
                        serverId: event.serverId,
                        diagnostics: event.diagnostics,
                    },
                });
            },
        );
        const cleanupLog = window.axon.onLanguageServerLog((event) => {
            window.axon.reportLanguagesApiEvent({
                event: "log",
                payload: {
                    rootPath: event.folderPath,
                    serverId: event.serverId,
                    level: event.level,
                    message: event.message,
                },
            });
        });
        return () => {
            cleanupDiagnostics();
            cleanupLog();
        };
    }, []);
};
