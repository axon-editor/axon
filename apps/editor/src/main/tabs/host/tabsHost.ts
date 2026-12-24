/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
    TabInfo,
    TabOpenFileRequest,
    TabOpenResult,
} from "@axon/tabs-api";
import type {
    TabsHostPayload,
    TabsHostRequest,
    TabsHostResult,
} from "../../../shared/tabs/tabs";
import { createRendererRequestHost } from "../../extensions/host/bridge/rendererRequestHost";

const TABS_REQUEST_TIMEOUT_MS = 5000;

export interface TabsHostDependencies {
    sendToRenderer: (rendererId: number, request: TabsHostRequest) => boolean;
}

export interface TabsHost {
    openFile(
        rendererId: number | null,
        request: unknown,
    ): Promise<TabOpenResult>;
    close(rendererId: number | null, request: unknown): Promise<TabOpenResult>;
    reveal(rendererId: number | null, path: unknown): Promise<TabOpenResult>;
    list(rendererId: number | null): Promise<TabInfo[]>;
    getActive(rendererId: number | null): Promise<TabInfo | null>;
    handleResult(rendererId: number, payload: unknown): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

const normalizePath = (
    raw: unknown,
): { ok: true; path: string } | { ok: false; message: string } => {
    if (typeof raw !== "string" || raw.trim() === "") {
        return { ok: false, message: "A tab path is required." };
    }
    return { ok: true, path: raw.trim() };
};

const normalizeOpenFileRequest = (
    raw: unknown,
):
    | { ok: true; request: TabOpenFileRequest }
    | { ok: false; message: string } => {
    if (!isRecord(raw)) {
        return { ok: false, message: "An openFile request is required." };
    }
    const pathResult = normalizePath(raw.path);
    if (!pathResult.ok) return pathResult;

    const line = raw.line;
    if (
        line !== undefined &&
        (typeof line !== "number" || !Number.isInteger(line) || line < 1)
    ) {
        return { ok: false, message: "Tab line must be a positive integer." };
    }
    const column = raw.column;
    if (
        column !== undefined &&
        (typeof column !== "number" || !Number.isInteger(column) || column < 1)
    ) {
        return { ok: false, message: "Tab column must be a positive integer." };
    }

    return {
        ok: true,
        request: {
            path: pathResult.path,
            line: line as number | undefined,
            column: column as number | undefined,
        },
    };
};

const normalizeCloseRequest = (
    raw: unknown,
): { ok: true; path: string } | { ok: false; message: string } => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A close request is required." };
    }
    return normalizePath(raw.path);
};

const normalizeTabsHostResult = (raw: unknown): TabsHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The tabs host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? ""
              : "Tab operation failed.";
    const tab = isRecord(raw.tab) ? (raw.tab as unknown as TabInfo) : undefined;
    const tabs = Array.isArray(raw.tabs) ? (raw.tabs as TabInfo[]) : undefined;
    const active =
        raw.active === null
            ? null
            : isRecord(raw.active)
              ? (raw.active as unknown as TabInfo)
              : undefined;
    return { ok: raw.ok, message, tab, tabs, active };
};

export const createTabsHost = (deps: TabsHostDependencies): TabsHost => {
    const bridge = createRendererRequestHost<TabsHostPayload, TabsHostResult>({
        timeoutMs: TABS_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The tabs host did not respond in time.",
        unavailableMessage: "No renderer window is available for tabs.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeTabsHostResult,
        send: (rendererId, requestId, payload) => {
            // The payload carries the operation and its arguments. Adding requestId
            // here keeps the renderer event shape identical for every operation.
            return deps.sendToRenderer(rendererId, { ...payload, requestId });
        },
    });

    const openFile = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<TabOpenResult> => {
        const normalized = normalizeOpenFileRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message };
        }
        const result = await bridge.request(rendererId, {
            operation: "openFile",
            request: normalized.request,
        });
        return { ok: result.ok, message: result.message, tab: result.tab };
    };

    const close = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<TabOpenResult> => {
        const normalized = normalizeCloseRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message };
        }
        const result = await bridge.request(rendererId, {
            operation: "close",
            request: { path: normalized.path },
        });
        return { ok: result.ok, message: result.message, tab: result.tab };
    };

    const reveal = async (
        rendererId: number | null,
        rawPath: unknown,
    ): Promise<TabOpenResult> => {
        const normalized = normalizePath(rawPath);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message };
        }
        const result = await bridge.request(rendererId, {
            operation: "reveal",
            path: normalized.path,
        });
        return { ok: result.ok, message: result.message, tab: result.tab };
    };

    const list = async (rendererId: number | null): Promise<TabInfo[]> => {
        const result = await bridge.request(rendererId, { operation: "list" });
        // List is a query with a direct array return in the public contract, so a
        // missing renderer or malformed response degrades to an empty tab list.
        return result.ok && Array.isArray(result.tabs) ? result.tabs : [];
    };

    const getActive = async (
        rendererId: number | null,
    ): Promise<TabInfo | null> => {
        const result = await bridge.request(rendererId, {
            operation: "getActive",
        });
        // Null means no active tab or no reachable renderer, matching the contract
        // that callers check before acting on a tab.
        return result.ok && result.active !== undefined ? result.active : null;
    };

    return {
        openFile,
        close,
        reveal,
        list,
        getActive,
        handleResult: (rendererId, payload) => {
            // Renderer matching and result validation are owned by the shared bridge.
            bridge.handleResult(rendererId, payload);
        },
    };
};

let configuredTabsHost: TabsHost | null = null;

export const configureTabsHost = (host: TabsHost | null) => {
    configuredTabsHost = host;
};

export const getTabsHost = () => configuredTabsHost;
