/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { app } from "electron";
import { MAX_TOAST_ACTION_URL_LENGTH } from "@axon/toast-api";
import { isHttpsUrl } from "../../../shared/url/externalUrl";

const TOAST_MARKDOWN_TIMEOUT_MS = 10_000;
const TOAST_MARKDOWN_MAX_REDIRECTS = 5;
export const TOAST_MARKDOWN_MAX_BYTES = 1024 * 1024;

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export type RemoteToastMarkdownResult =
    | { ok: true; content: string }
    | { ok: false; message: string };

const fail = (message: string): RemoteToastMarkdownResult => ({
    ok: false,
    message,
});

const readBoundedBody = async (
    response: Response,
): Promise<string | null> => {
    if (response.body && typeof response.body.getReader === "function") {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let totalBytes = 0;
        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                if (!value) continue;
                totalBytes += value.byteLength;
                if (totalBytes > TOAST_MARKDOWN_MAX_BYTES) {
                    await reader.cancel();
                    return null;
                }
                chunks.push(value);
            }
        } finally {
            reader.releaseLock();
        }
        return Buffer.concat(chunks).toString("utf-8");
    }

    // Test doubles and older runtime shims may not expose a readable body
    // stream, so the byte cap is still enforced after decoding the text.
    const text = await response.text();
    return Buffer.byteLength(text, "utf-8") > TOAST_MARKDOWN_MAX_BYTES
        ? null
        : text;
};

// Toast Markdown actions can point at any extension-supplied URL, so main
// enforces https on every redirect hop, a fixed timeout, and a byte cap before
// handing content to the preview host. The renderer CSP blocks arbitrary remote
// connections anyway, and keeping the fetch here gives us one place to audit
// redirect behavior.
export const fetchRemoteToastMarkdown = async (
    rawUrl: unknown,
): Promise<RemoteToastMarkdownResult> => {
    if (typeof rawUrl !== "string" || rawUrl.trim().length === 0) {
        return fail("A Markdown URL is required.");
    }
    const url = rawUrl.trim();
    if (url.length > MAX_TOAST_ACTION_URL_LENGTH) {
        return fail(
            `Markdown URL must be ${MAX_TOAST_ACTION_URL_LENGTH} characters or fewer.`,
        );
    }
    if (!isHttpsUrl(url)) {
        return fail("Toast Markdown URL must be an HTTPS URL.");
    }

    const controller = new AbortController();
    const timeout = setTimeout(
        () => controller.abort(),
        TOAST_MARKDOWN_TIMEOUT_MS,
    );
    try {
        let currentUrl = url;
        for (let redirects = 0; ; redirects += 1) {
            if (!isHttpsUrl(currentUrl)) {
                return fail("Toast Markdown URL must be an HTTPS URL.");
            }
            const response = await fetch(currentUrl, {
                signal: controller.signal,
                // Redirects are followed manually so each hop is validated
                // before the request leaves main.
                redirect: "manual",
                headers: {
                    Accept: "text/markdown, text/plain;q=0.9, */*;q=0.8",
                    "User-Agent": `Axon/${app.getVersion()}`,
                },
            });

            if (REDIRECT_STATUSES.has(response.status)) {
                const location = response.headers.get("location");
                if (!location) {
                    return fail(
                        "The Markdown document redirect was missing a location.",
                    );
                }
                if (redirects >= TOAST_MARKDOWN_MAX_REDIRECTS) {
                    return fail(
                        "The Markdown document redirected too many times.",
                    );
                }
                let nextUrl: string;
                try {
                    nextUrl = new URL(location, currentUrl).toString();
                } catch {
                    return fail(
                        "The Markdown document redirected to an invalid URL.",
                    );
                }
                if (!isHttpsUrl(nextUrl)) {
                    return fail(
                        "The Markdown document redirected to an untrusted URL.",
                    );
                }
                currentUrl = nextUrl;
                continue;
            }

            if (!response.ok) {
                return fail(
                    `The Markdown document returned HTTP ${response.status}.`,
                );
            }

            const contentLength = Number(
                response.headers.get("content-length"),
            );
            if (
                Number.isSafeInteger(contentLength) &&
                contentLength > TOAST_MARKDOWN_MAX_BYTES
            ) {
                return fail("The Markdown document is too large.");
            }

            const content = await readBoundedBody(response);
            if (content === null) {
                return fail("The Markdown document is too large.");
            }
            return { ok: true, content };
        }
    } catch (err) {
        if (
            typeof err === "object" &&
            err !== null &&
            (err as { name?: unknown }).name === "AbortError"
        ) {
            return fail("The Markdown document request timed out.");
        }
        return fail("The Markdown document could not be fetched.");
    } finally {
        clearTimeout(timeout);
    }
};
