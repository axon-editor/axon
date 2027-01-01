/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    DEFAULT_TOAST_DURATION_MS,
    MAX_TOAST_DURATION_MS,
    MIN_TOAST_DURATION_MS,
} from "@axon/toast-api";
import { MAX_VISIBLE_TOASTS, resolveToastDurationMs } from "../model/toastModel";
import {
    clearToasts,
    dismissToast,
    getToastSnapshot,
    showToast,
    subscribeToToasts,
} from "./toastStore";

beforeEach(() => {
    clearToasts();
});

describe("toastStore", () => {
    it("applies level-specific duration defaults and clamps explicit values", () => {
        expect(resolveToastDurationMs("info")).toBe(
            DEFAULT_TOAST_DURATION_MS.info,
        );
        expect(resolveToastDurationMs("error")).toBe(
            DEFAULT_TOAST_DURATION_MS.error,
        );
        expect(resolveToastDurationMs("success", 500)).toBe(
            MIN_TOAST_DURATION_MS,
        );
        expect(resolveToastDurationMs("warning", 999_999)).toBe(
            MAX_TOAST_DURATION_MS,
        );
    });

    it("shows toasts with normalized fields and notifies subscribers", () => {
        const listener = vi.fn();
        const unsubscribe = subscribeToToasts(listener);

        showToast({
            id: "toast-1",
            level: "success",
            title: "Indexed",
            message: "Indexed 42 files.",
            image: { url: "https://cdn.example.com/thumb.png" },
            action: {
                type: "link",
                label: "Open",
                url: "https://axon.dev",
            },
        });

        expect(getToastSnapshot()).toEqual([
            {
                id: "toast-1",
                level: "success",
                title: "Indexed",
                message: "Indexed 42 files.",
                image: { url: "https://cdn.example.com/thumb.png" },
                action: {
                    type: "link",
                    label: "Open",
                    url: "https://axon.dev",
                },
                durationMs: DEFAULT_TOAST_DURATION_MS.success,
                revision: 1,
            },
        ]);
        expect(listener).toHaveBeenCalledTimes(1);

        clearToasts();
        expect(listener).toHaveBeenCalledTimes(2);
        expect(getToastSnapshot()).toEqual([]);

        unsubscribe();
        showToast({ id: "toast-2", message: "After unsubscribe." });
        expect(listener).toHaveBeenCalledTimes(2);
        clearToasts();
    });

    it("updates matching ids in place and bumps the revision", () => {
        showToast({ id: "progress", message: "Scanning 1/2", level: "info" });
        showToast({ id: "other", message: "Other." });
        showToast({
            id: "progress",
            message: "Scanning 2/2",
            level: "success",
        });

        expect(getToastSnapshot()).toMatchObject([
            {
                id: "progress",
                message: "Scanning 2/2",
                level: "success",
                revision: 2,
            },
            { id: "other", revision: 1 },
        ]);
    });

    it("keeps only the newest toasts within the visible stack limit", () => {
        for (let index = 0; index < MAX_VISIBLE_TOASTS + 2; index += 1) {
            showToast({ id: `toast-${index}`, message: `Message ${index}` });
        }

        expect(getToastSnapshot().map((toast) => toast.id)).toEqual(
            Array.from(
                { length: MAX_VISIBLE_TOASTS },
                (_, index) => `toast-${index + 2}`,
            ),
        );
    });

    it("dismisses existing toasts and reports missing ids", () => {
        showToast({ id: "toast-1", message: "First." });
        showToast({ id: "toast-2", message: "Second." });

        expect(dismissToast("missing")).toBe(false);
        expect(dismissToast("toast-1")).toBe(true);
        expect(getToastSnapshot().map((toast) => toast.id)).toEqual([
            "toast-2",
        ]);
    });
});
