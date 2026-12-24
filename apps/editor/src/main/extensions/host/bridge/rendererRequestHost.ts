/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Main-to-renderer request/response bridge shared by extension capability hosts.
// A capability host creates a request id, sends one event to a specific
// renderer, and resolves only after that renderer acknowledges the request.
// Keeping this in one place prevents previews and tabs from drifting on timeout,
// renderer matching, or malformed result handling.

interface PendingRendererRequest<Result> {
    rendererId: number;
    resolve: (result: Result) => void;
    timer: ReturnType<typeof setTimeout>;
}

export interface RendererRequestHostOptions<Payload, Result> {
    timeoutMs: number;
    timeoutMessage: string;
    unavailableMessage: string;
    createRequestId: () => string;
    createFailureResult: (message: string) => Result;
    normalizeResult: (raw: unknown) => Result;
    send: (rendererId: number, requestId: string, payload: Payload) => boolean;
}

export interface RendererRequestHost<Payload, Result> {
    request(rendererId: number | null, payload: Payload): Promise<Result>;
    handleResult(rendererId: number, raw: unknown): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

export const createRendererRequestHost = <Payload, Result>(
    options: RendererRequestHostOptions<Payload, Result>,
): RendererRequestHost<Payload, Result> => {
    const pending = new Map<string, PendingRendererRequest<Result>>();

    const finish = (requestId: string, result: Result) => {
        const request = pending.get(requestId);
        if (!request) return;
        // Clear the timeout before resolving so a late timer cannot overwrite the
        // renderer's real acknowledgement.
        clearTimeout(request.timer);
        pending.delete(requestId);
        request.resolve(result);
    };

    const request = async (rendererId: number | null, payload: Payload) => {
        if (rendererId === null) {
            return options.createFailureResult(options.unavailableMessage);
        }

        const requestId = options.createRequestId();
        const resultPromise = new Promise<Result>((resolve) => {
            // Register the pending entry before send. A synchronous send failure then
            // goes through the same finish path as a normal renderer response.
            const timer = setTimeout(() => {
                pending.delete(requestId);
                resolve(options.createFailureResult(options.timeoutMessage));
            }, options.timeoutMs);
            pending.set(requestId, { rendererId, resolve, timer });
        });

        const sent = options.send(rendererId, requestId, payload);
        if (!sent) {
            finish(
                requestId,
                options.createFailureResult(options.unavailableMessage),
            );
        }

        return resultPromise;
    };

    const handleResult = (rendererId: number, raw: unknown) => {
        if (!isRecord(raw) || typeof raw.requestId !== "string") return;
        const request = pending.get(raw.requestId);
        // A result from another window must not resolve this request. Renderer ids
        // are part of the routing contract even though request ids are random.
        if (!request || request.rendererId !== rendererId) return;

        finish(raw.requestId, options.normalizeResult(raw.result));
    };

    return { request, handleResult };
};
