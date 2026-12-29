/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type { WebviewActionResult } from "@axon/webview-api";
import type {
    WebviewApiHostRequest,
    WebviewApiHostResult,
} from "../../../../../shared/webview/extensionApi/webviewApi";
import { createRendererRequestHost } from "../../../host/bridge/rendererRequestHost";
import {
    normalizeWebviewHostResult,
    normalizeWebviewOpenRequest,
} from "../model/webviewApiNormalizers";

const WEBVIEW_REQUEST_TIMEOUT_MS = 10_000;

type WebviewApiHostPayload = Omit<WebviewApiHostRequest, "requestId">;

export interface WebviewHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: WebviewApiHostRequest,
    ) => boolean;
}

export interface WebviewHost {
    open(
        rendererId: number | null,
        extensionId: unknown,
    ): Promise<WebviewActionResult>;
    handleResult(rendererId: number, payload: unknown): void;
}

export const createWebviewHost = (
    deps: WebviewHostDependencies,
): WebviewHost => {
    const bridge = createRendererRequestHost<
        WebviewApiHostPayload,
        WebviewApiHostResult
    >({
        timeoutMs: WEBVIEW_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The webview host did not respond in time.",
        unavailableMessage: "No renderer window is available for webviews.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeWebviewHostResult,
        send: (rendererId, requestId, payload) => {
            // The extension id is pinned by the runtime capability. Routing the
            // validated request to the invoking window keeps webview opens
            // isolated when several editor windows are open.
            return deps.sendToRenderer(rendererId, {
                ...payload,
                requestId,
            });
        },
    });

    return {
        async open(rendererId, extensionId) {
            const normalized = normalizeWebviewOpenRequest(extensionId);
            if (!normalized.ok) {
                return { ok: false, message: normalized.message };
            }
            return bridge.request(rendererId, {
                operation: "open",
                extensionId: normalized.value,
            });
        },
        handleResult: (rendererId, payload) => {
            bridge.handleResult(rendererId, payload);
        },
    };
};

let configuredWebviewHost: WebviewHost | null = null;

export const configureWebviewHost = (host: WebviewHost | null) => {
    configuredWebviewHost = host;
};

export const getWebviewHost = () => configuredWebviewHost;
