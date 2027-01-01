/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
    app: { getVersion: () => "test" },
}));

import {
    configureExtensionPreviewHost,
    type ExtensionPreviewHost,
} from "../../extensions/host/preview/previewHost";
import {
    fetchRemoteToastMarkdown,
    TOAST_MARKDOWN_MAX_BYTES,
} from "./fetchRemoteToastMarkdown";
import { openToastMarkdown } from "./openToastMarkdown";

const MARKDOWN_URL =
    "https://raw.githubusercontent.com/axon-editor/axon/v4.7.0/docs/releases/v4.7.0.md";

const createResponse = (overrides: {
    status?: number;
    ok?: boolean;
    headers?: Record<string, string>;
    text?: string;
    body?: Response["body"];
}) => ({
    status: overrides.status ?? 200,
    ok: overrides.ok ?? true,
    headers: {
        get: (name: string) =>
            overrides.headers?.[name.toLowerCase()] ?? null,
    },
    body: overrides.body ?? null,
    text: async () => overrides.text ?? "",
});

beforeEach(() => {
    configureExtensionPreviewHost(null);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    configureExtensionPreviewHost(null);
});

describe("fetchRemoteToastMarkdown", () => {
    it("fetches https Markdown and rejects non-https or invalid URLs", async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            createResponse({ text: "# Release notes" }),
        );
        vi.stubGlobal("fetch", fetchMock);

        await expect(fetchRemoteToastMarkdown(` ${MARKDOWN_URL} `)).resolves.toEqual({
            ok: true,
            content: "# Release notes",
        });
        expect(fetchMock).toHaveBeenCalledWith(
            MARKDOWN_URL,
            expect.objectContaining({
                redirect: "manual",
                headers: expect.objectContaining({
                    Accept: expect.stringContaining("text/markdown"),
                    "User-Agent": "Axon/test",
                }),
            }),
        );

        await expect(
            fetchRemoteToastMarkdown("http://example.com/notes.md"),
        ).resolves.toEqual({
            ok: false,
            message: "Toast Markdown URL must be an HTTPS URL.",
        });
        await expect(fetchRemoteToastMarkdown("not a url")).resolves.toEqual({
            ok: false,
            message: "Toast Markdown URL must be an HTTPS URL.",
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("validates every redirect hop and caps redirect count", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                createResponse({
                    status: 302,
                    ok: false,
                    headers: { location: "/moved.md" },
                }),
            )
            .mockResolvedValueOnce(createResponse({ text: "# Moved" }));
        vi.stubGlobal("fetch", fetchMock);

        await expect(fetchRemoteToastMarkdown(MARKDOWN_URL)).resolves.toEqual({
            ok: true,
            content: "# Moved",
        });
        expect(fetchMock).toHaveBeenNthCalledWith(
            2,
            "https://raw.githubusercontent.com/moved.md",
            expect.anything(),
        );

        fetchMock.mockReset();
        fetchMock.mockResolvedValueOnce(
            createResponse({
                status: 301,
                ok: false,
                headers: { location: "http://example.com/downgrade.md" },
            }),
        );
        await expect(fetchRemoteToastMarkdown(MARKDOWN_URL)).resolves.toEqual({
            ok: false,
            message: "The Markdown document redirected to an untrusted URL.",
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);

        fetchMock.mockReset();
        fetchMock.mockImplementation(async () =>
            createResponse({
                status: 307,
                ok: false,
                headers: { location: MARKDOWN_URL },
            }),
        );
        await expect(fetchRemoteToastMarkdown(MARKDOWN_URL)).resolves.toEqual({
            ok: false,
            message: "The Markdown document redirected too many times.",
        });
        expect(fetchMock).toHaveBeenCalledTimes(6);
    });

    it("reports HTTP failures and enforces the byte cap", async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            createResponse({ status: 404, ok: false }),
        );
        vi.stubGlobal("fetch", fetchMock);
        await expect(fetchRemoteToastMarkdown(MARKDOWN_URL)).resolves.toEqual({
            ok: false,
            message: "The Markdown document returned HTTP 404.",
        });

        fetchMock.mockResolvedValue(
            createResponse({
                headers: {
                    "content-length": String(TOAST_MARKDOWN_MAX_BYTES + 1),
                },
                text: "small",
            }),
        );
        await expect(fetchRemoteToastMarkdown(MARKDOWN_URL)).resolves.toEqual({
            ok: false,
            message: "The Markdown document is too large.",
        });

        fetchMock.mockResolvedValue(
            createResponse({ text: "x".repeat(TOAST_MARKDOWN_MAX_BYTES + 1) }),
        );
        await expect(fetchRemoteToastMarkdown(MARKDOWN_URL)).resolves.toEqual({
            ok: false,
            message: "The Markdown document is too large.",
        });
    });

    it("streams a body and stops reading once the cap is exceeded", async () => {
        const cancel = vi.fn(async () => undefined);
        const chunks = [
            new Uint8Array(TOAST_MARKDOWN_MAX_BYTES),
            new Uint8Array(1),
        ];
        const reader = {
            read: vi
                .fn()
                .mockResolvedValueOnce({ done: false, value: chunks[0] })
                .mockResolvedValueOnce({ done: false, value: chunks[1] }),
            cancel,
            releaseLock: vi.fn(),
        };
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue(
                createResponse({
                    body: {
                        getReader: () => reader,
                    } as unknown as Response["body"],
                }),
            ),
        );

        await expect(fetchRemoteToastMarkdown(MARKDOWN_URL)).resolves.toEqual({
            ok: false,
            message: "The Markdown document is too large.",
        });
        expect(cancel).toHaveBeenCalled();
        expect(reader.releaseLock).toHaveBeenCalled();
    });

    it("times out a stalled request", async () => {
        vi.useFakeTimers();
        const fetchMock = vi.fn(
            (_url: string, init?: { signal?: AbortSignal }) =>
                new Promise((_resolve, reject) => {
                    init?.signal?.addEventListener("abort", () => {
                        const error = new Error("Aborted");
                        error.name = "AbortError";
                        reject(error);
                    });
                }),
        );
        vi.stubGlobal("fetch", fetchMock);

        const promise = fetchRemoteToastMarkdown(MARKDOWN_URL);
        await vi.advanceTimersByTimeAsync(10_000);
        await expect(promise).resolves.toEqual({
            ok: false,
            message: "The Markdown document request timed out.",
        });
    });

    it("reports network failures without leaking raw errors", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn().mockRejectedValue(new Error("offline")),
        );
        await expect(fetchRemoteToastMarkdown(MARKDOWN_URL)).resolves.toEqual({
            ok: false,
            message: "The Markdown document could not be fetched.",
        });
    });
});

describe("openToastMarkdown", () => {
    it("fetches the document and opens it in the extension preview host", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue(createResponse({ text: "# Notes" })),
        );
        const previewHost: ExtensionPreviewHost = {
            open: vi.fn(async () => ({
                ok: true,
                message: "Mounted markdown preview.",
                previewId: "preview-1",
            })),
            handleResult: vi.fn(),
        };
        configureExtensionPreviewHost(previewHost);

        await expect(
            openToastMarkdown(9, {
                url: MARKDOWN_URL,
                title: " Release notes ",
            }),
        ).resolves.toEqual({
            ok: true,
            message: "Opened Markdown preview.",
        });
        expect(previewHost.open).toHaveBeenCalledWith(9, {
            kind: "markdown",
            content: "# Notes",
            title: "Release notes",
        });
    });

    it("surfaces validation, fetch, and preview failures", async () => {
        await expect(
            openToastMarkdown(9, { url: "http://example.com/notes.md" }),
        ).resolves.toEqual({
            ok: false,
            message: "Toast Markdown URL must be an HTTPS URL.",
        });

        const fetchMock = vi
            .fn()
            .mockResolvedValue(createResponse({ text: "# Notes" }));
        vi.stubGlobal("fetch", fetchMock);

        configureExtensionPreviewHost({
            open: vi.fn(async () => ({
                ok: false,
                message: "Previews are disabled.",
            })),
            handleResult: vi.fn(),
        });
        await expect(
            openToastMarkdown(9, { url: MARKDOWN_URL }),
        ).resolves.toEqual({
            ok: false,
            message: "Previews are disabled.",
        });

        fetchMock.mockRejectedValueOnce(new Error("offline"));
        configureExtensionPreviewHost({
            open: vi.fn(async () => ({
                ok: true,
                message: "Mounted.",
                previewId: "preview-1",
            })),
            handleResult: vi.fn(),
        });
        await expect(
            openToastMarkdown(9, { url: MARKDOWN_URL }),
        ).resolves.toEqual({
            ok: false,
            message: "The Markdown document could not be fetched.",
        });
    });
});
