/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
    OutputActionResult,
    OutputGetResult,
} from "@axon/output-api";
import type {
    OutputApiHostPayload,
    OutputApiHostRequest,
    OutputApiHostResult,
} from "../../../../../shared/output/extensionApi/outputApi";
import { createRendererRequestHost } from "../../../host/bridge/rendererRequestHost";
import {
    normalizeOutputAppendRequest,
    normalizeOutputExtensionId,
    normalizeOutputGetRequest,
    normalizeOutputHostResult,
} from "../model/outputApiNormalizers";

const OUTPUT_REQUEST_TIMEOUT_MS = 10_000;

export interface OutputHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: OutputApiHostRequest,
    ) => boolean;
}

export interface OutputHost {
    append(
        rendererId: number | null,
        extensionId: unknown,
        request: unknown,
    ): Promise<OutputActionResult>;
    get(rendererId: number | null, request?: unknown): Promise<OutputGetResult>;
    open(rendererId: number | null): Promise<OutputActionResult>;
    handleResult(rendererId: number, payload: unknown): void;
}

export const createOutputHost = (
    deps: OutputHostDependencies,
): OutputHost => {
    const bridge = createRendererRequestHost<
        OutputApiHostPayload,
        OutputApiHostResult
    >({
        timeoutMs: OUTPUT_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The output host did not respond in time.",
        unavailableMessage: "No renderer window is available for output.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeOutputHostResult,
        send: (rendererId, requestId, payload) => {
            // Output entries and panel state live in the invoking window, so
            // every append, read, and open targets that renderer only.
            return deps.sendToRenderer(rendererId, {
                ...payload,
                requestId,
            });
        },
    });

    return {
        async append(rendererId, extensionId, rawRequest) {
            const normalizedExtensionId = normalizeOutputExtensionId(extensionId);
            if (!normalizedExtensionId.ok) {
                return { ok: false, message: normalizedExtensionId.message };
            }
            const normalizedRequest = normalizeOutputAppendRequest(rawRequest);
            if (!normalizedRequest.ok) {
                return { ok: false, message: normalizedRequest.message };
            }
            const result = await bridge.request(rendererId, {
                operation: "append",
                extensionId: normalizedExtensionId.value,
                request: normalizedRequest.value,
            });
            return { ok: result.ok, message: result.message };
        },
        async get(rendererId, rawRequest) {
            const normalized = normalizeOutputGetRequest(rawRequest);
            if (!normalized.ok) {
                return { ok: false, message: normalized.message, entries: [] };
            }
            const result = await bridge.request(rendererId, {
                operation: "get",
                request: normalized.value,
            });
            return {
                ok: result.ok,
                message: result.message,
                entries: result.entries ?? [],
            };
        },
        async open(rendererId) {
            const result = await bridge.request(rendererId, {
                operation: "open",
            });
            return { ok: result.ok, message: result.message };
        },
        handleResult: (rendererId, payload) => {
            bridge.handleResult(rendererId, payload);
        },
    };
};

let configuredOutputHost: OutputHost | null = null;

export const configureOutputHost = (host: OutputHost | null) => {
    configuredOutputHost = host;
};

export const getOutputHost = () => configuredOutputHost;
