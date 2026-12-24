/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { EventEmitter } from "events";
import https from "https";
import { createHash } from "crypto";
import { describe, expect, it, vi } from "vitest";
import { downloadVerifiedArchive } from "./downloadArchive";

function response(statusCode: number, body: Buffer) {
    const result = new EventEmitter() as EventEmitter & {
        statusCode: number;
        headers: Record<string, string>;
    };
    result.statusCode = statusCode;
    result.headers = {};
    queueMicrotask(() => {
        result.emit("data", body);
        result.emit("end");
    });
    return result;
}

describe("downloadVerifiedArchive", () => {
    it("returns a verified archive from a successful response", async () => {
        const body = Buffer.from("managed debugger");
        const sha256 = createHash("sha256").update(body).digest("hex");
        vi.spyOn(https, "get").mockImplementation(((
            _url: unknown,
            callback: unknown,
        ) => {
            const request = new EventEmitter() as EventEmitter & {
                setTimeout: () => void;
            };
            request.setTimeout = () => undefined;
            queueMicrotask(() =>
                (callback as (value: ReturnType<typeof response>) => void)(
                    response(200, body),
                ),
            );
            return request;
        }) as unknown as typeof https.get);

        await expect(
            downloadVerifiedArchive({
                url: "https://example.test/debugger",
                sha256,
            }),
        ).resolves.toEqual(body);
        vi.restoreAllMocks();
    });

    it("rejects a response when the archive digest does not match", async () => {
        const body = Buffer.from("tampered debugger");
        vi.spyOn(https, "get").mockImplementation(((
            _url: unknown,
            callback: unknown,
        ) => {
            const request = new EventEmitter() as EventEmitter & {
                setTimeout: () => void;
            };
            request.setTimeout = () => undefined;
            queueMicrotask(() =>
                (callback as (value: ReturnType<typeof response>) => void)(
                    response(200, body),
                ),
            );
            return request;
        }) as unknown as typeof https.get);

        await expect(
            downloadVerifiedArchive({
                url: "https://example.test/debugger",
                sha256: "0".repeat(64),
                maxRetries: 0,
            }),
        ).rejects.toThrow("SHA-256 verification");
        vi.restoreAllMocks();
    });
});
