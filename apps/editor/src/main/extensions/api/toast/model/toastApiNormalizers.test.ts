/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    DEFAULT_TOAST_DURATION_MS,
    MAX_TOAST_ACTION_LABEL_LENGTH,
    MAX_TOAST_DURATION_MS,
    MAX_TOAST_MESSAGE_LENGTH,
    MAX_TOAST_TITLE_LENGTH,
    MIN_TOAST_DURATION_MS,
} from "@axon/toast-api";
import {
    normalizeToastDismissRequest,
    normalizeToastExtensionId,
    normalizeToastHostResult,
    normalizeToastOpenMarkdownRequest,
    normalizeToastShowRequest,
    scopeToastId,
} from "./toastApiNormalizers";

describe("toastApiNormalizers", () => {
    it("normalizes defaults and preserves rich toast content", () => {
        expect(
            normalizeToastShowRequest({
                title: "  Indexed workspace  ",
                message: "Indexed 42 files.",
                image: {
                    url: " https://cdn.example.com/thumb.png ",
                    alt: "  Workspace preview  ",
                },
                action: {
                    type: "openMarkdown",
                    label: " View release notes ",
                    url: "https://raw.githubusercontent.com/a/b.md",
                    title: " Release notes ",
                },
                id: "  scan-progress  ",
            }),
        ).toEqual({
            ok: true,
            value: {
                level: "info",
                title: "Indexed workspace",
                message: "Indexed 42 files.",
                image: {
                    url: "https://cdn.example.com/thumb.png",
                    alt: "Workspace preview",
                },
                action: {
                    type: "openMarkdown",
                    label: "View release notes",
                    url: "https://raw.githubusercontent.com/a/b.md",
                    title: "Release notes",
                },
                id: "scan-progress",
                durationMs: DEFAULT_TOAST_DURATION_MS.info,
            },
        });
    });

    it("uses level-specific default durations and accepts explicit durations", () => {
        expect(
            normalizeToastShowRequest({ message: "Saved.", level: "success" }),
        ).toEqual({
            ok: true,
            value: {
                level: "success",
                message: "Saved.",
                durationMs: DEFAULT_TOAST_DURATION_MS.success,
            },
        });
        expect(
            normalizeToastShowRequest({ message: "Careful.", level: "warning" }),
        ).toEqual({
            ok: true,
            value: {
                level: "warning",
                message: "Careful.",
                durationMs: DEFAULT_TOAST_DURATION_MS.warning,
            },
        });
        expect(
            normalizeToastShowRequest({
                message: "Custom timing.",
                durationMs: 12_000,
            }),
        ).toMatchObject({ ok: true, value: { durationMs: 12_000 } });
    });

    it("accepts external link actions and rejects unsafe URLs", () => {
        expect(
            normalizeToastShowRequest({
                message: "Docs updated.",
                action: {
                    type: "link",
                    label: "Open docs",
                    url: "https://axon.dev/docs",
                },
            }),
        ).toMatchObject({
            ok: true,
            value: {
                action: {
                    type: "link",
                    label: "Open docs",
                    url: "https://axon.dev/docs",
                },
            },
        });
        expect(
            normalizeToastShowRequest({
                message: "Mail us.",
                action: {
                    type: "link",
                    label: "Email",
                    url: "mailto:hello@axon.dev",
                },
            }),
        ).toMatchObject({ ok: true });

        expect(
            normalizeToastShowRequest({
                message: "Bad link.",
                action: {
                    type: "link",
                    label: "Script",
                    url: "javascript:alert(1)",
                },
            }),
        ).toEqual({
            ok: false,
            message:
                "Toast link action URL must use http, https, mailto, or tel.",
        });
        expect(
            normalizeToastShowRequest({
                message: "Bad image.",
                image: { url: "http://cdn.example.com/thumb.png" },
            }),
        ).toEqual({
            ok: false,
            message: "Toast image URL must be an HTTPS URL.",
        });
        expect(
            normalizeToastShowRequest({
                message: "Bad markdown.",
                action: {
                    type: "openMarkdown",
                    label: "Notes",
                    url: "http://example.com/notes.md",
                },
            }),
        ).toEqual({
            ok: false,
            message: "Toast Markdown action URL must be an HTTPS URL.",
        });
    });

    it("validates required fields and limits", () => {
        expect(normalizeToastShowRequest(null)).toEqual({
            ok: false,
            message: "A toast request must be an object.",
        });
        expect(normalizeToastShowRequest({ message: "   " })).toEqual({
            ok: false,
            message: "Toast message is required.",
        });
        expect(
            normalizeToastShowRequest({
                message: "x".repeat(MAX_TOAST_MESSAGE_LENGTH + 1),
            }),
        ).toEqual({
            ok: false,
            message: `Toast message must be ${MAX_TOAST_MESSAGE_LENGTH} characters or fewer.`,
        });
        expect(
            normalizeToastShowRequest({ message: "Hi", level: "debug" }),
        ).toEqual({
            ok: false,
            message: "Toast level must be info, success, warning, or error.",
        });
        expect(
            normalizeToastShowRequest({
                message: "Hi",
                title: "x".repeat(MAX_TOAST_TITLE_LENGTH + 1),
            }),
        ).toEqual({
            ok: false,
            message: `Toast title must be ${MAX_TOAST_TITLE_LENGTH} characters or fewer.`,
        });
        expect(
            normalizeToastShowRequest({ message: "Hi", title: 42 }),
        ).toEqual({
            ok: false,
            message: "Toast title must be a string.",
        });
        expect(
            normalizeToastShowRequest({ message: "Hi", id: "  " }),
        ).toEqual({
            ok: false,
            message: "Toast id must be a non-empty string.",
        });
        expect(
            normalizeToastShowRequest({ message: "Hi", durationMs: 1.5 }),
        ).toEqual({
            ok: false,
            message: `Toast duration must be an integer between ${MIN_TOAST_DURATION_MS} and ${MAX_TOAST_DURATION_MS} milliseconds.`,
        });
        expect(
            normalizeToastShowRequest({
                message: "Hi",
                durationMs: MIN_TOAST_DURATION_MS - 1,
            }),
        ).toEqual({
            ok: false,
            message: `Toast duration must be between ${MIN_TOAST_DURATION_MS} and ${MAX_TOAST_DURATION_MS} milliseconds.`,
        });
        expect(
            normalizeToastShowRequest({
                message: "Hi",
                action: {
                    type: "link",
                    label: "x".repeat(MAX_TOAST_ACTION_LABEL_LENGTH + 1),
                    url: "https://axon.dev",
                },
            }),
        ).toEqual({
            ok: false,
            message: `Toast action label must be ${MAX_TOAST_ACTION_LABEL_LENGTH} characters or fewer.`,
        });
    });

    it("normalizes dismiss, open-Markdown, extension id, and result payloads", () => {
        expect(normalizeToastDismissRequest({ id: "  toast-1  " })).toEqual({
            ok: true,
            value: { id: "toast-1" },
        });
        expect(normalizeToastDismissRequest({ id: "" })).toEqual({
            ok: false,
            message: "Toast id is required.",
        });
        expect(
            normalizeToastOpenMarkdownRequest({
                url: " https://raw.githubusercontent.com/a/b.md ",
                title: " Notes ",
            }),
        ).toEqual({
            ok: true,
            value: {
                url: "https://raw.githubusercontent.com/a/b.md",
                title: "Notes",
            },
        });
        expect(
            normalizeToastOpenMarkdownRequest({
                url: "http://raw.githubusercontent.com/a/b.md",
            }),
        ).toEqual({
            ok: false,
            message: "Toast Markdown URL must be an HTTPS URL.",
        });
        expect(normalizeToastExtensionId("  axon.test  ")).toEqual({
            ok: true,
            value: "axon.test",
        });
        expect(normalizeToastExtensionId("")).toEqual({
            ok: false,
            message: "Extension id is required.",
        });
        expect(
            scopeToastId("axon.a:b", "toast/1"),
        ).toBe("extension:axon.a%3Ab:toast%2F1");
        expect(normalizeToastHostResult({ ok: true, message: "Shown." })).toEqual(
            { ok: true, message: "Shown." },
        );
        expect(normalizeToastHostResult({ ok: "yes" })).toEqual({
            ok: false,
            message: "The toast host returned an invalid result.",
        });
    });
});
