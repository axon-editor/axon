/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type { OutputEntry } from "@axon/output-api";
import type {
    OutputApiHostRequest,
    OutputApiHostResult,
} from "../../../../../shared/output/extensionApi/outputApi";
import { createOutputHost } from "./outputHost";

const RENDERER_ID = 121;
const EXTENSION_ID = "axon.test.output";
const ENTRY: OutputEntry = {
    id: 1,
    time: "12:00:00",
    level: "info",
    source: EXTENSION_ID,
    message: "Indexed workspace.",
};

const resultFor = (request: OutputApiHostRequest): OutputApiHostResult => {
    if (request.operation === "append") {
        return { ok: true, message: "Appended output entry." };
    }
    if (request.operation === "get") {
        return {
            ok: true,
            message: "Read output entries.",
            entries: [ENTRY],
        };
    }
    return { ok: true, message: "Opened Output panel." };
};

const createRespondingHost = () => {
    const requests: OutputApiHostRequest[] = [];
    const host = createOutputHost({
        sendToRenderer: (rendererId, request) => {
            expect(rendererId).toBe(RENDERER_ID);
            requests.push(request);
            queueMicrotask(() => {
                host.handleResult(rendererId, {
                    requestId: request.requestId,
                    result: resultFor(request),
                });
            });
            return true;
        },
    });
    return { host, requests };
};

describe("OutputHost", () => {
    it("routes append, snapshot reads, and panel opens", async () => {
        const { host, requests } = createRespondingHost();

        await expect(
            host.append(RENDERER_ID, ` ${EXTENSION_ID} `, {
                message: "Indexed workspace.",
                level: "success",
            }),
        ).resolves.toEqual({
            ok: true,
            message: "Appended output entry.",
        });
        await expect(
            host.get(RENDERER_ID, { limit: 25 }),
        ).resolves.toEqual({
            ok: true,
            message: "Read output entries.",
            entries: [ENTRY],
        });
        await expect(host.open(RENDERER_ID)).resolves.toEqual({
            ok: true,
            message: "Opened Output panel.",
        });

        expect(requests.map((request) => request.operation)).toEqual([
            "append",
            "get",
            "open",
        ]);
        expect(requests[0]).toMatchObject({
            operation: "append",
            extensionId: EXTENSION_ID,
            request: { message: "Indexed workspace.", level: "success" },
        });
        expect(requests[1]).toMatchObject({
            operation: "get",
            request: { limit: 25 },
        });
    });

    it("rejects malformed requests before sending them", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createOutputHost({ sendToRenderer });

        await expect(
            host.append(RENDERER_ID, "", { message: "Hello" }),
        ).resolves.toEqual({
            ok: false,
            message: "Extension id is required.",
        });
        await expect(
            host.append(RENDERER_ID, EXTENSION_ID, { message: "" }),
        ).resolves.toEqual({
            ok: false,
            message: "Output message is required.",
        });
        await expect(
            host.append(RENDERER_ID, EXTENSION_ID, {
                message: "x".repeat(10_001),
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Output message must be 10000 characters or fewer.",
        });
        await expect(
            host.append(RENDERER_ID, EXTENSION_ID, {
                message: "Hello",
                level: "debug",
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Output level must be info, success, warning, or error.",
        });
        await expect(host.get(RENDERER_ID, { limit: 0 })).resolves.toEqual({
            ok: false,
            message: "Output limit must be a positive integer.",
            entries: [],
        });
        await expect(host.get(RENDERER_ID, { limit: 1.5 })).resolves.toEqual({
            ok: false,
            message: "Output limit must be a positive integer.",
            entries: [],
        });
        await expect(host.get(RENDERER_ID, { limit: 201 })).resolves.toEqual({
            ok: false,
            message: "Output limit cannot exceed 200.",
            entries: [],
        });
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("returns failure results without a renderer", async () => {
        const host = createOutputHost({ sendToRenderer: () => false });
        await expect(
            host.append(RENDERER_ID, EXTENSION_ID, { message: "Hello" }),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for output.",
        });
        await expect(host.get(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for output.",
            entries: [],
        });
        await expect(host.open(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for output.",
        });
    });
});
