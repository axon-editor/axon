/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type {
    ToastApiHostRequest,
    ToastApiHostResult,
} from "../../../../../shared/toast/extensionApi/toastApi";
import { createToastHost } from "./toastHost";

const RENDERER_ID = 41;
const EXTENSION_ID = "axon.test.toasts";

const createRespondingHost = () => {
    const requests: ToastApiHostRequest[] = [];
    const host = createToastHost({
        sendToRenderer: (rendererId, request) => {
            expect(rendererId).toBe(RENDERER_ID);
            requests.push(request);
            queueMicrotask(() => {
                host.handleResult(rendererId, {
                    requestId: request.requestId,
                    result: {
                        ok: true,
                        message:
                            request.operation === "show"
                                ? "Showed toast."
                                : "Dismissed toast.",
                    },
                });
            });
            return true;
        },
    });
    return { host, requests };
};

describe("ToastHost", () => {
    it("scopes extension ids before sending show and dismiss requests", async () => {
        const { host, requests } = createRespondingHost();

        await expect(
            host.show(RENDERER_ID, ` ${EXTENSION_ID} `, {
                id: "scan",
                level: "success",
                message: "Indexed workspace.",
                image: { url: "https://cdn.example.com/thumb.png" },
                action: {
                    type: "link",
                    label: "Open docs",
                    url: "https://axon.dev/docs",
                },
                durationMs: 5_000,
            }),
        ).resolves.toEqual({ ok: true, message: "Showed toast." });
        await expect(
            host.dismiss(RENDERER_ID, EXTENSION_ID, { id: "scan" }),
        ).resolves.toEqual({ ok: true, message: "Dismissed toast." });

        expect(requests.map((request) => request.operation)).toEqual([
            "show",
            "dismiss",
        ]);
        expect(requests[0]).toMatchObject({
            operation: "show",
            extensionId: EXTENSION_ID,
            request: {
                id: "extension:axon.test.toasts:scan",
                level: "success",
                message: "Indexed workspace.",
                durationMs: 5_000,
            },
        });
        expect(requests[1]).toMatchObject({
            operation: "dismiss",
            extensionId: EXTENSION_ID,
            request: { id: "extension:axon.test.toasts:scan" },
        });
    });

    it("generates a scoped id when the extension omits one", async () => {
        const { host, requests } = createRespondingHost();

        await host.show(RENDERER_ID, EXTENSION_ID, { message: "Saved." });

        const request = requests[0];
        expect(request.operation).toBe("show");
        if (request.operation !== "show") return;
        expect(request.request.id).toMatch(
            /^extension:axon\.test\.toasts:[0-9a-f-]{36}$/,
        );
        expect(request.request.level).toBe("info");
        expect(request.request.durationMs).toBe(4_000);
    });

    it("keeps extension namespaces isolated", async () => {
        const { host, requests } = createRespondingHost();

        await host.show(RENDERER_ID, "axon.a", {
            id: "shared",
            message: "First.",
        });
        await host.show(RENDERER_ID, "axon.b", {
            id: "shared",
            message: "Second.",
        });

        const first = requests[0];
        const second = requests[1];
        if (first.operation !== "show" || second.operation !== "show") return;
        expect(first.request.id).not.toBe(second.request.id);
    });

    it("rejects malformed requests before sending them", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createToastHost({ sendToRenderer });

        await expect(
            host.show(RENDERER_ID, "", { message: "Hello" }),
        ).resolves.toEqual({
            ok: false,
            message: "Extension id is required.",
        });
        await expect(
            host.show(RENDERER_ID, EXTENSION_ID, { message: " " }),
        ).resolves.toEqual({
            ok: false,
            message: "Toast message is required.",
        });
        await expect(
            host.dismiss(RENDERER_ID, EXTENSION_ID, { id: "" }),
        ).resolves.toEqual({
            ok: false,
            message: "Toast id is required.",
        });
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("returns failure results without a renderer", async () => {
        const host = createToastHost({ sendToRenderer: () => false });
        await expect(
            host.show(RENDERER_ID, EXTENSION_ID, { message: "Hello" }),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for toasts.",
        });
        await expect(
            host.dismiss(RENDERER_ID, EXTENSION_ID, { id: "toast" }),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for toasts.",
        });
    });

    it("ignores results from other renderers", async () => {
        const pending: ToastApiHostRequest[] = [];
        const host = createToastHost({
            sendToRenderer: (_rendererId, request) => {
                pending.push(request);
                return true;
            },
        });

        const showPromise = host.show(RENDERER_ID, EXTENSION_ID, {
            message: "Hello.",
        });
        const request = pending[0];
        host.handleResult(RENDERER_ID + 1, {
            requestId: request.requestId,
            result: { ok: true, message: "Wrong window." },
        });
        host.handleResult(RENDERER_ID, {
            requestId: request.requestId,
            result: { ok: true, message: "Right window." } satisfies ToastApiHostResult,
        });

        await expect(showPromise).resolves.toEqual({
            ok: true,
            message: "Right window.",
        });
    });
});
