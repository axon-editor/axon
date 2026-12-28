/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    DEFAULT_SETTINGS,
    normalizeSettings,
} from "@axon-editor/shared/core/settings";
import {
    applySettingsPatch,
    collectResetKeys,
    diffSettingsKeys,
    findUnknownPatchKey,
    readSettingsPath,
    resolveSettingsRoot,
    setSettingsPath,
} from "./settingsApiModel";

const ROOTS = [{ path: "/workspace" }, { path: "/workspace-other" }];

describe("settingsApiModel", () => {
    it("resolves global, active, and explicit settings roots", () => {
        expect(resolveSettingsRoot(null, "/workspace", ROOTS)).toEqual({
            ok: true,
            path: null,
        });
        expect(resolveSettingsRoot(undefined, "/workspace", ROOTS)).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(resolveSettingsRoot(undefined, null, [])).toEqual({
            ok: true,
            path: null,
        });
        expect(
            resolveSettingsRoot("/workspace-other", "/workspace", ROOTS),
        ).toEqual({
            ok: true,
            path: "/workspace-other",
        });
        expect(resolveSettingsRoot("/outside", "/workspace", ROOTS)).toEqual({
            ok: false,
            message: "The requested root is not an open workspace root.",
        });
        expect(
            resolveSettingsRoot("axon://settings", "/workspace", ROOTS),
        ).toEqual({
            ok: false,
            message: "Settings root must be a filesystem path.",
        });
        expect(
            resolveSettingsRoot("../outside", "/workspace", ROOTS),
        ).toEqual({
            ok: false,
            message: "Settings paths cannot contain parent directory segments.",
        });
    });

    it("reads and immutably sets nested setting paths", () => {
        const defaults = normalizeSettings(DEFAULT_SETTINGS);
        expect(readSettingsPath(defaults, "editor.themeId")).toEqual({
            found: true,
            value: defaults.editor.themeId,
        });
        expect(readSettingsPath(defaults, "editor.unknown")).toEqual({
            found: false,
            value: undefined,
        });
        const next = setSettingsPath(defaults, "editor.fontSize", 18);
        expect(next.editor.fontSize).toBe(18);
        expect(defaults.editor.fontSize).toBe(14);
    });

    it("applies nested patches and rejects unknown patch keys", () => {
        const defaults = normalizeSettings(DEFAULT_SETTINGS);
        const next = applySettingsPatch(defaults, {
            editor: { fontSize: 16, themeId: "catppuccin-mocha" },
            terminal: { commandSuggestions: false },
        });
        expect(next.editor.fontSize).toBe(16);
        expect(next.editor.themeId).toBe("catppuccin-mocha");
        expect(next.terminal.commandSuggestions).toBe(false);
        expect(defaults.editor.fontSize).toBe(14);
        expect(
            findUnknownPatchKey(defaults, {
                editor: { fontSize: 16, missing: true },
            }),
        ).toBe("editor.missing");
        expect(
            findUnknownPatchKey(defaults, { editor: { fontSize: 16 } }),
        ).toBeNull();
    });

    it("reports changed dotted keys and reset key collections", () => {
        const defaults = normalizeSettings(DEFAULT_SETTINGS);
        const next = applySettingsPatch(defaults, {
            editor: { fontSize: 16 },
            terminal: { commandSuggestions: false },
        });
        expect(diffSettingsKeys(defaults, next)).toEqual([
            "editor.fontSize",
            "terminal.commandSuggestions",
        ]);
        expect(diffSettingsKeys(defaults, defaults)).toEqual([]);
        expect(
            collectResetKeys({
                key: "editor.fontSize",
                keys: ["editor.themeId", "editor.fontSize"],
            }),
        ).toEqual(["editor.fontSize", "editor.themeId"]);
    });
});
