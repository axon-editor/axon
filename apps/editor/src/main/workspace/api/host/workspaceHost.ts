/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
    WorkspaceActionResult,
    WorkspaceDirectoryResult,
    WorkspaceDisposable,
    WorkspaceFilesChangedEvent,
    WorkspaceIndexResult,
    WorkspaceReadFileResult,
    WorkspaceRootInfo,
    WorkspaceSearchResult,
} from "@axon/workspace-api";
import type {
    WorkspaceApiHostPayload,
    WorkspaceApiHostRequest,
    WorkspaceApiHostResult,
} from "../../../../shared/workspace/extensionApi/workspaceApi";
import { createRendererRequestHost } from "../../../extensions/host/bridge/rendererRequestHost";
import {
    normalizeIndexRequest,
    normalizeReadDirectoryRequest,
    normalizeReadFileRequest,
    normalizeSearchRequest,
    normalizeWorkspaceFilesChangedEvent,
    normalizeWorkspaceHostResult,
    normalizeWriteFileRequest,
} from "../model/workspaceApiNormalizers";

// Workspace searches and first-time index builds can legitimately run for more
// than the five seconds tab and terminal UI mutations allow. The longer bound
// keeps slow large-repository reads from failing as transport timeouts while
// still releasing a renderer that hung or closed mid-request.
const WORKSPACE_REQUEST_TIMEOUT_MS = 30_000;

interface WorkspaceFileChangeListener {
    extensionId: string;
    rendererId: number | null;
    listener: (event: WorkspaceFilesChangedEvent) => void;
}

export interface WorkspaceHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: WorkspaceApiHostRequest,
    ) => boolean;
}

export interface WorkspaceHost {
    getRoots(rendererId: number | null): Promise<WorkspaceRootInfo[]>;
    getActiveRoot(rendererId: number | null): Promise<WorkspaceRootInfo | null>;
    readDirectory(
        rendererId: number | null,
        request: unknown,
    ): Promise<WorkspaceDirectoryResult>;
    readFile(
        rendererId: number | null,
        request: unknown,
    ): Promise<WorkspaceReadFileResult>;
    writeFile(
        rendererId: number | null,
        request: unknown,
    ): Promise<WorkspaceActionResult>;
    search(
        rendererId: number | null,
        request: unknown,
    ): Promise<WorkspaceSearchResult>;
    getIndex(
        rendererId: number | null,
        request: unknown,
    ): Promise<WorkspaceIndexResult>;
    onFilesChanged(
        extensionId: string,
        rendererId: number | null,
        listener: (event: WorkspaceFilesChangedEvent) => void,
    ): WorkspaceDisposable;
    handleResult(rendererId: number, payload: unknown): void;
    handleEvent(rendererId: number, payload: unknown): void;
    releaseExtension(extensionId: string): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

export const createWorkspaceHost = (
    deps: WorkspaceHostDependencies,
): WorkspaceHost => {
    const listeners = new Map<string, Set<WorkspaceFileChangeListener>>();
    const bridge = createRendererRequestHost<
        WorkspaceApiHostPayload,
        WorkspaceApiHostResult
    >({
        timeoutMs: WORKSPACE_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The workspace host did not respond in time.",
        unavailableMessage: "No renderer window is available for the workspace.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeWorkspaceHostResult,
        send: (rendererId, requestId, payload) => {
            // The payload already carries the operation and validated arguments.
            // The bridge only injects the correlation id echoed by the renderer.
            return deps.sendToRenderer(rendererId, {
                ...payload,
                requestId,
            } as WorkspaceApiHostRequest);
        },
    });

    const getRoots = async (
        rendererId: number | null,
    ): Promise<WorkspaceRootInfo[]> => {
        const result = await bridge.request(rendererId, {
            operation: "getRoots",
        });
        // Root queries have no failure channel in the public contract, so a
        // missing window or malformed response reads as no open roots.
        return result.ok ? (result.roots ?? []) : [];
    };

    const getActiveRoot = async (
        rendererId: number | null,
    ): Promise<WorkspaceRootInfo | null> => {
        const result = await bridge.request(rendererId, {
            operation: "getActiveRoot",
        });
        return result.ok ? (result.root ?? null) : null;
    };

    const readDirectory = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<WorkspaceDirectoryResult> => {
        const normalized = normalizeReadDirectoryRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message };
        }
        const result = await bridge.request(rendererId, {
            operation: "readDirectory",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            path: result.path,
            entries: result.ok ? (result.entries ?? []) : undefined,
        };
    };

    const readFile = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<WorkspaceReadFileResult> => {
        const normalized = normalizeReadFileRequest(rawRequest);
        if (!normalized.ok) return normalized;
        const result = await bridge.request(rendererId, {
            operation: "readFile",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            file: result.file,
        };
    };

    const writeFile = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<WorkspaceActionResult> => {
        const normalized = normalizeWriteFileRequest(rawRequest);
        if (!normalized.ok) return normalized;
        const result = await bridge.request(rendererId, {
            operation: "writeFile",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            path: result.path,
        };
    };

    const search = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<WorkspaceSearchResult> => {
        const normalized = normalizeSearchRequest(rawRequest);
        if (!normalized.ok) {
            return { ...normalized, matches: [] };
        }
        const result = await bridge.request(rendererId, {
            operation: "search",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            matches: result.ok ? (result.matches ?? []) : [],
        };
    };

    const getIndex = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<WorkspaceIndexResult> => {
        const normalized = normalizeIndexRequest(rawRequest);
        if (!normalized.ok) return normalized;
        const result = await bridge.request(rendererId, {
            operation: "getIndex",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            index: result.ok ? result.index : undefined,
        };
    };

    const onFilesChanged = (
        extensionId: string,
        rendererId: number | null,
        listener: (event: WorkspaceFilesChangedEvent) => void,
    ): WorkspaceDisposable => {
        if (typeof listener !== "function") {
            throw new Error("Workspace file change listener must be a function.");
        }
        let extensionListeners = listeners.get(extensionId);
        if (!extensionListeners) {
            extensionListeners = new Set();
            listeners.set(extensionId, extensionListeners);
        }
        const record: WorkspaceFileChangeListener = {
            extensionId,
            rendererId,
            listener,
        };
        extensionListeners.add(record);
        return {
            dispose: () => {
                const current = listeners.get(extensionId);
                if (!current) return;
                current.delete(record);
                if (current.size === 0) listeners.delete(extensionId);
            },
        };
    };

    const handleEvent = (rendererId: number, raw: unknown) => {
        if (!isRecord(raw) || raw.event !== "files-changed") return;
        const event = normalizeWorkspaceFilesChangedEvent(raw.payload);
        if (!event) return;
        for (const extensionListeners of listeners.values()) {
            for (const record of [...extensionListeners]) {
                // Listeners registered during a renderer-scoped activation only
                // observe that window's workspace. A null renderer id means the
                // extension registered outside a window command, so it falls back
                // to observing any window instead of becoming permanently silent.
                if (
                    record.rendererId !== null &&
                    record.rendererId !== rendererId
                ) {
                    continue;
                }
                record.listener(event);
            }
        }
    };

    return {
        getRoots,
        getActiveRoot,
        readDirectory,
        readFile,
        writeFile,
        search,
        getIndex,
        onFilesChanged,
        handleResult: (rendererId, payload) => {
            // Sender matching and timeout correlation stay in the shared bridge so
            // workspace results cannot drift from previews, tabs, or agents.
            bridge.handleResult(rendererId, payload);
        },
        handleEvent,
        releaseExtension: (extensionId) => {
            // Deactivation removes every watcher subscription the extension left
            // behind even when it forgot to dispose the returned disposable.
            listeners.delete(extensionId);
        },
    };
};

let configuredWorkspaceHost: WorkspaceHost | null = null;

export const configureWorkspaceHost = (host: WorkspaceHost | null) => {
    configuredWorkspaceHost = host;
};

export const getWorkspaceHost = () => configuredWorkspaceHost;
