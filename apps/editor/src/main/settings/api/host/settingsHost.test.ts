/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type { AxonSettings } from "@axon/settings-api";
import {
    normalizeSettings,
} from "../../../../shared/core/settings";
import type {
    SettingsApiHostRequest,
    SettingsApiHostResult,
} from "../../../../shared/core/extensionApi/settingsApi";
import { createSettingsHost } from "./settingsHost";

const RENDERER_ID = 61;
const OTHER_RENDERER_ID = 62;
const EXTENSION_ID = "axon.test.settings";
const OTHER_EXTENSION_ID = "axon.other.settings";
const SETTINGS_DOCUMENT: AxonSettings = normalizeSettings({
    editor: { fontSize: 16, themeId: "catppuccin-mocha" },
});
const DEFAULTS_DOCUMENT: AxonSettings = normalizeSettings({
    editor: { fontSize: 14 },
});

const resultFor = (request: SettingsApiHostRequest): SettingsApiHostResult => {
    if (request.operation === "getDefaults") {
        return {
            ok: true,
            message: "Loaded defaults.",
            defaults: DEFAULTS_DOCUMENT,
            value: request.request.key ? 14 : undefined,
        };
    }
    if (request.operation === "get") {
        return request.request.key
            ? { ok: true, message: "Read setting.", value: "catppuccin-mocha" }
            : {
                  ok: true,
                  message: "Loaded settings.",
                  settings: SETTINGS_DOCUMENT,
              };
    }
    if (request.operation === "open") {
        return { ok: true, message: "Opened Settings." };
    }
    return {
        ok: true,
        message: "Saved settings.",
        settings: SETTINGS_DOCUMENT,
    };
};

const createRespondingHost = () => {
    const requests: SettingsApiHostRequest[] = [];
    const host = createSettingsHost({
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

describe("SettingsHost", () => {
    it("routes settings reads and writes through the renderer bridge", async () => {
        const { host, requests } = createRespondingHost();

        const all = await host.get(RENDERER_ID, {});
        expect(all.ok).toBe(true);
        expect(all.settings?.editor.fontSize).toBe(16);
        const value = await host.get(RENDERER_ID, {
            key: "editor.themeId",
        });
        expect(value).toEqual({
            ok: true,
            message: "Read setting.",
            value: "catppuccin-mocha",
        });
        const defaults = await host.getDefaults(RENDERER_ID, {
            key: "editor.fontSize",
        });
        expect(defaults.value).toBe(14);
        const updated = await host.set(RENDERER_ID, {
            key: "editor.fontSize",
            value: 16,
        });
        expect(updated.settings?.editor.fontSize).toBe(16);
        await expect(
            host.update(RENDERER_ID, {
                patch: { editor: { fontSize: 16 } },
            }),
        ).resolves.toMatchObject({ ok: true });
        await expect(
            host.reset(RENDERER_ID, { keys: ["editor.fontSize"] }),
        ).resolves.toMatchObject({ ok: true });
        await expect(
            host.preview(RENDERER_ID, {
                patch: { editor: { themeId: "catppuccin-mocha" } },
            }),
        ).resolves.toMatchObject({ ok: true });
        await expect(host.clearPreview(RENDERER_ID)).resolves.toMatchObject({
            ok: true,
        });
        await expect(host.open(RENDERER_ID)).resolves.toEqual({
            ok: true,
            message: "Opened Settings.",
        });

        expect(requests.map((request) => request.operation)).toEqual([
            "get",
            "get",
            "getDefaults",
            "set",
            "update",
            "reset",
            "preview",
            "clearPreview",
            "open",
        ]);
        expect(requests[3]).toMatchObject({
            operation: "set",
            request: { key: "editor.fontSize", value: 16 },
        });
    });

    it("rejects malformed requests before sending them to a renderer", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createSettingsHost({ sendToRenderer });

        await expect(
            host.get(RENDERER_ID, { key: "editor..fontSize" }),
        ).resolves.toEqual({
            ok: false,
            message: "Settings key must use dot-separated setting names.",
        });
        await expect(
            host.get(RENDERER_ID, { rootPath: 12 }),
        ).resolves.toEqual({
            ok: false,
            message: "Settings root path must be a string or null.",
        });
        await expect(
            host.set(RENDERER_ID, { key: "editor.fontSize" }),
        ).resolves.toEqual({
            ok: false,
            message: "Setting value is required.",
        });
        await expect(
            host.update(RENDERER_ID, { patch: {} }),
        ).resolves.toEqual({
            ok: false,
            message: "A settings patch cannot be empty.",
        });
        await expect(
            host.reset(RENDERER_ID, { keys: [] }),
        ).resolves.toEqual({
            ok: false,
            message: "Settings keys must be a non-empty array.",
        });
        await expect(
            host.preview(RENDERER_ID, {
                patch: { editor: { fontSize: NaN } },
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Setting value must be a finite number.",
        });
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("returns failure defaults when the renderer returns no saved settings", async () => {
        const host = createSettingsHost({
            sendToRenderer: () => false,
        });
        await expect(host.get(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for settings.",
        });
        await expect(
            host.update(RENDERER_ID, {
                patch: { editor: { fontSize: 16 } },
            }),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for settings.",
        });
    });

    it("scopes change events by renderer and cleans up listeners", () => {
        const host = createSettingsHost({ sendToRenderer: () => true });
        const listener = vi.fn();
        const otherRenderer = vi.fn();
        const nullRenderer = vi.fn();
        const first = host.onDidChange(EXTENSION_ID, RENDERER_ID, listener);
        host.onDidChange(OTHER_EXTENSION_ID, OTHER_RENDERER_ID, otherRenderer);
        host.onDidChange(OTHER_EXTENSION_ID, null, nullRenderer);

        const payload = {
            rootPath: "/workspace",
            settings: SETTINGS_DOCUMENT,
            changedKeys: ["editor.fontSize"],
        };
        host.handleEvent(RENDERER_ID, {
            event: "settings-changed",
            payload,
        });

        expect(listener).toHaveBeenCalledWith(
            expect.objectContaining({ editor: expect.anything() }),
            ["editor.fontSize"],
        );
        expect(nullRenderer).toHaveBeenCalledTimes(1);
        expect(otherRenderer).not.toHaveBeenCalled();

        first.dispose();
        host.handleEvent(RENDERER_ID, {
            event: "settings-changed",
            payload,
        });
        expect(listener).toHaveBeenCalledTimes(1);
        expect(nullRenderer).toHaveBeenCalledTimes(2);

        host.releaseExtension(OTHER_EXTENSION_ID);
        host.handleEvent(OTHER_RENDERER_ID, {
            event: "settings-changed",
            payload,
        });
        expect(otherRenderer).not.toHaveBeenCalled();
    });
});
