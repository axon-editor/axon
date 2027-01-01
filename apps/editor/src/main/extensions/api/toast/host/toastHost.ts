/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type { ToastActionResult } from "@axon/toast-api";
import type {
    ToastApiHostPayload,
    ToastApiHostRequest,
    ToastApiHostResult,
    ToastHostDismissRequest,
    ToastHostShowRequest,
} from "../../../../../shared/toast/extensionApi/toastApi";
import { createRendererRequestHost } from "../../../host/bridge/rendererRequestHost";
import {
    normalizeToastDismissRequest,
    normalizeToastExtensionId,
    normalizeToastHostResult,
    normalizeToastShowRequest,
    scopeToastId,
} from "../model/toastApiNormalizers";

const TOAST_REQUEST_TIMEOUT_MS = 10_000;

export interface ToastHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: ToastApiHostRequest,
    ) => boolean;
}

export interface ToastHost {
    show(
        rendererId: number | null,
        extensionId: unknown,
        request: unknown,
    ): Promise<ToastActionResult>;
    dismiss(
        rendererId: number | null,
        extensionId: unknown,
        request: unknown,
    ): Promise<ToastActionResult>;
    handleResult(rendererId: number, payload: unknown): void;
}

export const createToastHost = (
    deps: ToastHostDependencies,
): ToastHost => {
    const bridge = createRendererRequestHost<
        ToastApiHostPayload,
        ToastApiHostResult
    >({
        timeoutMs: TOAST_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The toast host did not respond in time.",
        unavailableMessage: "No renderer window is available for toasts.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeToastHostResult,
        send: (rendererId, requestId, payload) => {
            // Toast state lives in the invoking window, so every show and
            // dismiss targets that renderer only.
            return deps.sendToRenderer(rendererId, {
                ...payload,
                requestId,
            });
        },
    });

    return {
        async show(rendererId, extensionId, rawRequest) {
            const normalizedExtensionId =
                normalizeToastExtensionId(extensionId);
            if (!normalizedExtensionId.ok) {
                return {
                    ok: false,
                    message: normalizedExtensionId.message,
                };
            }
            const normalizedRequest = normalizeToastShowRequest(rawRequest);
            if (!normalizedRequest.ok) {
                return { ok: false, message: normalizedRequest.message };
            }
            // Caller-provided ids are local to the extension. Prefixing the scoped
            // id here prevents collisions with other extensions and internal toasts.
            const localId = normalizedRequest.value.id ?? randomUUID();
            const request: ToastHostShowRequest = {
                ...normalizedRequest.value,
                id: scopeToastId(normalizedExtensionId.value, localId),
            };
            const result = await bridge.request(rendererId, {
                operation: "show",
                extensionId: normalizedExtensionId.value,
                request,
            });
            return { ok: result.ok, message: result.message };
        },
        async dismiss(rendererId, extensionId, rawRequest) {
            const normalizedExtensionId =
                normalizeToastExtensionId(extensionId);
            if (!normalizedExtensionId.ok) {
                return {
                    ok: false,
                    message: normalizedExtensionId.message,
                };
            }
            const normalizedRequest =
                normalizeToastDismissRequest(rawRequest);
            if (!normalizedRequest.ok) {
                return { ok: false, message: normalizedRequest.message };
            }
            const request: ToastHostDismissRequest = {
                id: scopeToastId(
                    normalizedExtensionId.value,
                    normalizedRequest.value.id,
                ),
            };
            const result = await bridge.request(rendererId, {
                operation: "dismiss",
                extensionId: normalizedExtensionId.value,
                request,
            });
            return { ok: result.ok, message: result.message };
        },
        handleResult: (rendererId, payload) => {
            bridge.handleResult(rendererId, payload);
        },
    };
};

let configuredToastHost: ToastHost | null = null;

export const configureToastHost = (host: ToastHost | null) => {
    configuredToastHost = host;
};

export const getToastHost = () => configuredToastHost;
