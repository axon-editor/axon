/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Diagnostics transport for every LSP session.
// Push publishDiagnostics, document pull requests, and workspace pull reports
// all normalize into the same EditorDiagnostic shape and pass through one
// per-server-file debounce before reaching the renderer. One queue owns
// debounce, cancellation, and renderer fan-out so push and pull diagnostics
// cannot drift apart. The module depends on the session transport rather than
// feature routing, which keeps initialization free of request-layer cycles.
import path from "path";
import url from "url";
import { BrowserWindow } from "electron";
import { type EditorDiagnostic } from "../../../../shared/editor/language/diagnostics/diagnostics";
import {
    type LanguageServerDiagnosticProvider,
    type LanguageServerDiagnosticsRefreshResult,
    type LanguageServerId,
} from "../../../../shared/editor/language/lsp/lsp";
import {
    emitLanguageServerLog,
    requestLanguageServer,
    type LanguageServerSession,
} from "../../session/session";

const DIAGNOSTICS_PUBLISH_DEBOUNCE_MS = 80;
const DIAGNOSTICS_PULL_DEBOUNCE_MS = 250;
const DIAGNOSTICS_PULL_TIMEOUT_MS = 15_000;
const WORKSPACE_DIAGNOSTICS_TIMEOUT_MS = 30_000;

const diagnosticsDebounceTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
>();
const pullDiagnosticsTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingDiagnosticsByFile = new Map<
    string,
    {
        folderPath: string;
        filePath: string;
        serverId: string;
        diagnostics: EditorDiagnostic[];
    }
>();

const diagnosticsPendingKey = (input: {
    folderPath: string;
    serverId: string;
    filePath: string;
}) => `${input.folderPath}::${input.serverId}::${input.filePath}`;

const isPathInsideWorkspace = (filePath: string, folderPath: string) => {
    const normalizedFile = path.resolve(filePath);
    const normalizedFolder = path.resolve(folderPath);
    const relativePath = path.relative(normalizedFolder, normalizedFile);
    return (
        relativePath === "" ||
        (!relativePath.startsWith("..") && !path.isAbsolute(relativePath))
    );
};

// Servers advertise pull diagnostics through `diagnosticProvider`. Keeping the
// normalized capability on the session lets sync and refresh paths skip
// unsupported servers without waiting for a JSON-RPC error on every request.
export const normalizeDiagnosticProvider = (
    initializeResult: unknown,
): LanguageServerDiagnosticProvider | null => {
    if (!initializeResult || typeof initializeResult !== "object") return null;
    const capabilities = (
        initializeResult as { capabilities?: { diagnosticProvider?: unknown } }
    ).capabilities;
    const provider = capabilities?.diagnosticProvider;
    if (!provider || typeof provider !== "object") return null;

    const rawProvider = provider as {
        identifier?: unknown;
        interFileDependencies?: unknown;
        workspaceDiagnostics?: unknown;
    };
    return {
        identifier:
            typeof rawProvider.identifier === "string"
                ? rawProvider.identifier
                : undefined,
        interFileDependencies: rawProvider.interFileDependencies === true,
        workspaceDiagnostics: rawProvider.workspaceDiagnostics === true,
    };
};

export const clearPendingDiagnosticsForSession = (
    session: LanguageServerSession,
) => {
    const prefix = `${session.folderPath}::${session.id}::`;
    // Both push and pull diagnostics are keyed by workspace, server, and file.
    // Disposing a session has to cancel both timer families or a late timer can
    // still fan out diagnostics after the server is gone.
    for (const [key, timer] of diagnosticsDebounceTimers) {
        if (!key.startsWith(prefix)) continue;
        clearTimeout(timer);
        diagnosticsDebounceTimers.delete(key);
        pendingDiagnosticsByFile.delete(key);
    }
    for (const [key, timer] of pullDiagnosticsTimers) {
        if (!key.startsWith(prefix)) continue;
        clearTimeout(timer);
        pullDiagnosticsTimers.delete(key);
    }
};

const normalizeLanguageServerDiagnosticSeverity = (
    severity: unknown,
): EditorDiagnostic["severity"] => {
    switch (severity) {
        case 1:
            return "error";
        case 2:
            return "warning";
        case 3:
            return "info";
        default:
            return "hint";
    }
};

// Push publishes and pull reports share range conversion, but the source has
// to remain per server so TypeScript and Tailwind diagnostics for the same file
// can coexist in the renderer cache.
const normalizeLanguageServerDiagnostics = (
    session: LanguageServerSession,
    filePath: string,
    rawDiagnostics: unknown,
): EditorDiagnostic[] => {
    if (!Array.isArray(rawDiagnostics)) return [];

    return rawDiagnostics
        .map((diagnostic): EditorDiagnostic | null => {
            if (!diagnostic || typeof diagnostic !== "object") return null;
            const rawDiagnostic = diagnostic as {
                message?: unknown;
                severity?: unknown;
                source?: unknown;
                code?: unknown;
                range?: {
                    start?: { line?: unknown; character?: unknown };
                    end?: { line?: unknown; character?: unknown };
                };
            };
            if (typeof rawDiagnostic.message !== "string") return null;

            const line =
                typeof rawDiagnostic.range?.start?.line === "number"
                    ? rawDiagnostic.range.start.line + 1
                    : 1;
            const column =
                typeof rawDiagnostic.range?.start?.character === "number"
                    ? rawDiagnostic.range.start.character + 1
                    : 1;
            const endLine =
                typeof rawDiagnostic.range?.end?.line === "number"
                    ? rawDiagnostic.range.end.line + 1
                    : line;
            const endColumn =
                typeof rawDiagnostic.range?.end?.character === "number"
                    ? rawDiagnostic.range.end.character + 1
                    : column + 1;
            const severity = normalizeLanguageServerDiagnosticSeverity(
                rawDiagnostic.severity,
            );
            const source =
                typeof rawDiagnostic.source === "string"
                    ? rawDiagnostic.source
                    : `lsp:${session.id}`;

            return {
                id: `${source}:${filePath}:${line}:${column}:${severity}:${rawDiagnostic.message}`,
                path: filePath,
                message: rawDiagnostic.message,
                line,
                column,
                endLine: Math.max(line, endLine),
                endColumn: Math.max(column + 1, endColumn),
                code:
                    typeof rawDiagnostic.code === "string" ||
                    typeof rawDiagnostic.code === "number"
                        ? rawDiagnostic.code
                        : undefined,
                severity,
                source,
            };
        })
        .filter(
            (diagnostic): diagnostic is EditorDiagnostic => diagnostic !== null,
        );
};

// Both push publishes and pull responses pass through this queue. Keeping one
// debounce path ensures an LSP server that answers a pull request while also
// publishing a notification cannot send duplicate marker updates to React.
const queueLanguageServerDiagnostics = (
    session: LanguageServerSession,
    filePath: string,
    diagnostics: EditorDiagnostic[],
) => {
    const pendingKey = diagnosticsPendingKey({
        folderPath: session.folderPath,
        serverId: session.id,
        filePath,
    });
    // Language servers can publish diagnostics on nearly every keystroke. I keep
    // only the latest payload per server/file pair and send it after a short
    // debounce so Monaco marker updates do not compete with typing and document
    // sync while the user is mid-edit.
    pendingDiagnosticsByFile.set(pendingKey, {
        folderPath: session.folderPath,
        filePath,
        serverId: session.id,
        diagnostics,
    });
    const existingTimer = diagnosticsDebounceTimers.get(pendingKey);
    if (existingTimer) clearTimeout(existingTimer);

    diagnosticsDebounceTimers.set(
        pendingKey,
        setTimeout(() => {
            diagnosticsDebounceTimers.delete(pendingKey);
            const latest = pendingDiagnosticsByFile.get(pendingKey);
            pendingDiagnosticsByFile.delete(pendingKey);
            if (!latest) return;

            // Fan-out still happens to every live BrowserWindow because Axon can have
            // multiple windows open, but the fan-out is now paid once per debounce
            // window instead of once per raw LSP publish.
            for (const window of BrowserWindow.getAllWindows()) {
                if (
                    !window.isDestroyed() &&
                    !window.webContents.isDestroyed()
                ) {
                    try {
                        window.webContents.send("lsp:diagnostics", latest);
                    } catch {
                        // Diagnostics can arrive while the app is closing. Dropping one late
                        // publish is safe; letting it crash the main process is not.
                    }
                }
            }
        }, DIAGNOSTICS_PUBLISH_DEBOUNCE_MS),
    );
};

export const publishLanguageServerDiagnostics = (
    session: LanguageServerSession,
    params: unknown,
) => {
    if (!params || typeof params !== "object") return;
    const diagnosticParams = params as {
        uri?: unknown;
        diagnostics?: unknown;
    };
    if (
        typeof diagnosticParams.uri !== "string" ||
        !Array.isArray(diagnosticParams.diagnostics)
    ) {
        return;
    }

    let filePath = "";
    try {
        filePath = url.fileURLToPath(diagnosticParams.uri);
    } catch {
        return;
    }

    queueLanguageServerDiagnostics(
        session,
        filePath,
        normalizeLanguageServerDiagnostics(
            session,
            filePath,
            diagnosticParams.diagnostics,
        ),
    );
};

// Pull servers only report when asked. Debouncing document pulls keeps every
// keystroke from racing a JSON-RPC diagnostic request while still updating
// Problems shortly after the user pauses.
export const scheduleDocumentDiagnosticsPull = (
    session: LanguageServerSession,
    filePath: string,
    uri: string,
) => {
    if (
        !session.initialized ||
        session.disposed ||
        !session.diagnosticProvider
    ) {
        return;
    }

    const pendingKey = diagnosticsPendingKey({
        folderPath: session.folderPath,
        serverId: session.id,
        filePath,
    });
    const existingTimer = pullDiagnosticsTimers.get(pendingKey);
    if (existingTimer) clearTimeout(existingTimer);

    pullDiagnosticsTimers.set(
        pendingKey,
        setTimeout(() => {
            pullDiagnosticsTimers.delete(pendingKey);
            void pullDocumentLanguageServerDiagnostics(session, filePath, uri);
        }, DIAGNOSTICS_PULL_DEBOUNCE_MS),
    );
};

export const pullDocumentLanguageServerDiagnostics = async (
    session: LanguageServerSession,
    filePath: string,
    uri: string,
): Promise<boolean> => {
    if (
        !session.initialized ||
        session.disposed ||
        !session.diagnosticProvider
    ) {
        return false;
    }

    try {
        const result = await requestLanguageServer(
            session,
            "textDocument/diagnostic",
            { textDocument: { uri } },
            DIAGNOSTICS_PULL_TIMEOUT_MS,
        );
        if (!result || typeof result !== "object") return false;
        const report = result as { kind?: unknown; items?: unknown };
        if (report.kind !== "full" || !Array.isArray(report.items))
            return false;

        queueLanguageServerDiagnostics(
            session,
            filePath,
            normalizeLanguageServerDiagnostics(session, filePath, report.items),
        );
        return true;
    } catch (error) {
        emitLanguageServerLog(
            session,
            "info",
            `Document diagnostics pull failed: ${
                error instanceof Error ? error.message : String(error)
            }`,
        );
        return false;
    }
};

export const pullWorkspaceLanguageServerDiagnostics = async (
    session: LanguageServerSession,
): Promise<boolean> => {
    if (
        !session.initialized ||
        session.disposed ||
        !session.diagnosticProvider?.workspaceDiagnostics
    ) {
        return false;
    }

    const provider = session.diagnosticProvider;
    try {
        const params: { previousResultIds: []; identifier?: string } = {
            previousResultIds: [],
        };
        if (provider.identifier) params.identifier = provider.identifier;

        const result = await requestLanguageServer(
            session,
            "workspace/diagnostic",
            params,
            WORKSPACE_DIAGNOSTICS_TIMEOUT_MS,
        );
        if (!result || typeof result !== "object") return true;
        const rawItems = (result as { items?: unknown }).items;
        if (!Array.isArray(rawItems)) return true;

        for (const report of rawItems) {
            if (!report || typeof report !== "object") continue;
            const rawReport = report as {
                kind?: unknown;
                uri?: unknown;
                items?: unknown;
            };
            if (
                rawReport.kind !== "full" ||
                typeof rawReport.uri !== "string" ||
                !Array.isArray(rawReport.items)
            ) {
                continue;
            }

            let filePath = "";
            try {
                filePath = url.fileURLToPath(rawReport.uri);
            } catch {
                continue;
            }
            // A workspace report can mention generated files outside the workspace
            // root. Filter before caching so Problems never lists unrelated repos.
            if (!isPathInsideWorkspace(filePath, session.folderPath)) continue;

            queueLanguageServerDiagnostics(
                session,
                filePath,
                normalizeLanguageServerDiagnostics(
                    session,
                    filePath,
                    rawReport.items,
                ),
            );
        }
        return true;
    } catch (error) {
        emitLanguageServerLog(
            session,
            "info",
            `Workspace diagnostics pull failed: ${
                error instanceof Error ? error.message : String(error)
            }`,
        );
        return false;
    }
};

// Manual Refresh Diagnostics asks every running pull-capable server for current
// data. Workspace-capable servers scan the project, while document-only servers
// refresh the files already synced into their session.
export const refreshWorkspaceLanguageServerDiagnosticsForSessions = async (
    sessions: Iterable<LanguageServerSession>,
    folderPath: string,
): Promise<LanguageServerDiagnosticsRefreshResult> => {
    const normalizedFolder = path.resolve(folderPath);
    const pullSessions = [...sessions].filter(
        (session) =>
            path.resolve(session.folderPath) === normalizedFolder &&
            session.initialized &&
            !session.disposed &&
            session.diagnosticProvider !== null,
    );
    if (pullSessions.length === 0) {
        return {
            ok: true,
            message: "No running language server supports pull diagnostics.",
            serverIds: [],
        };
    }

    const pulledServerIds = await Promise.all(
        pullSessions.map(async (session): Promise<LanguageServerId | null> => {
            const provider = session.diagnosticProvider;
            if (!provider) return null;

            if (provider.workspaceDiagnostics) {
                const pulled =
                    await pullWorkspaceLanguageServerDiagnostics(session);
                return pulled ? session.id : null;
            }

            const documents = [...session.syncedDocuments.keys()];
            if (documents.length === 0) return null;
            await Promise.all(
                documents.map(async (uri) => {
                    try {
                        await pullDocumentLanguageServerDiagnostics(
                            session,
                            url.fileURLToPath(uri),
                            uri,
                        );
                    } catch {
                        // A stale URI in syncedDocuments should not fail the whole refresh.
                    }
                }),
            );
            return session.id;
        }),
    );

    const serverIds = pulledServerIds.filter(
        (id): id is LanguageServerId => id !== null,
    );
    return {
        ok: true,
        message:
            serverIds.length === 0
                ? "No language server returned diagnostics for this workspace."
                : `Requested diagnostics from ${serverIds.join(", ")}.`,
        serverIds,
    };
};
