/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    getEnabledExtensionIconThemes,
    getEnabledExtensionThemes,
    resolveExtensionIconTheme,
    type ExtensionState,
    type ResolvedExtensionIconTheme,
    type ResolvedExtensionTheme,
} from "./extensions";

function theme(id: string, label: string, extensionName: string) {
    return { id, label, extensionName } as ResolvedExtensionTheme;
}

function iconTheme(id: string, label: string, extensionName: string) {
    return { id, label, extensionName } as ResolvedExtensionIconTheme;
}

function state(
    extensions: Array<{
        enabled: boolean;
        themes: ResolvedExtensionTheme[];
        iconThemes?: ResolvedExtensionIconTheme[];
    }>,
) {
    return { extensions } as ExtensionState;
}

describe("enabled extension themes", () => {
    it("keeps only the highest-precedence contribution for a theme ID", () => {
        const bundled = theme("one-dark", "One Dark", "Bundled Themes");
        const userOverride = theme("one-dark", "One Dark", "User Themes");

        expect(
            getEnabledExtensionThemes(
                state([
                    { enabled: true, themes: [bundled] },
                    { enabled: true, themes: [userOverride] },
                ]),
            ),
        ).toEqual([userOverride]);
    });

    it("omits disabled themes without disturbing unique enabled themes", () => {
        const enabled = theme("ayu-dark", "Ayu Dark", "Ayu");
        const disabled = theme("hidden", "Hidden", "Disabled Themes");

        expect(
            getEnabledExtensionThemes(
                state([
                    { enabled: false, themes: [disabled] },
                    { enabled: true, themes: [enabled] },
                ]),
            ),
        ).toEqual([enabled]);
    });
});

describe("enabled extension icon themes", () => {
    it("keeps only the highest-precedence icon theme contribution", () => {
        const bundled = iconTheme(
            "catppuccin-icons",
            "Catppuccin Icons",
            "Bundled Icons",
        );
        const userOverride = iconTheme(
            "catppuccin-icons",
            "Catppuccin Icons",
            "User Icons",
        );

        expect(
            getEnabledExtensionIconThemes(
                state([
                    { enabled: true, themes: [], iconThemes: [bundled] },
                    { enabled: true, themes: [], iconThemes: [userOverride] },
                ]),
            ),
        ).toEqual([userOverride]);
    });

    it("omits disabled icon themes from the picker", () => {
        const enabled = iconTheme("ghosty-icons", "Ghosty Icons", "Ghosty");
        const disabled = iconTheme("hidden", "Hidden", "Disabled Icons");

        expect(
            getEnabledExtensionIconThemes(
                state([
                    {
                        enabled: false,
                        themes: [],
                        iconThemes: [disabled],
                    },
                    {
                        enabled: true,
                        themes: [],
                        iconThemes: [enabled],
                    },
                ]),
            ),
        ).toEqual([enabled]);
    });

    it("falls back to Catppuccin when the persisted icon theme is gone", () => {
        const catppuccin = iconTheme(
            "catppuccin-icons",
            "Catppuccin Icons",
            "Axon",
        );
        const minimal = iconTheme("minimal-icons", "Minimal Icons", "Axon");

        expect(
            resolveExtensionIconTheme([minimal, catppuccin], "removed-pack"),
        ).toBe(catppuccin);
        expect(
            resolveExtensionIconTheme([minimal, catppuccin], "minimal-icons"),
        ).toBe(minimal);
        expect(resolveExtensionIconTheme([minimal], "removed-pack")).toBe(
            minimal,
        );
        expect(resolveExtensionIconTheme([], "removed-pack")).toBeNull();
    });
});
