/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type ITheme } from "@xterm/xterm";
import type {
    BuiltInThemeId,
    EditorSettings,
} from "../../../shared/core/settings";
import { editorFontStack } from "../../../renderer/shared/lib/fonts/fonts";
import { colorWithAlpha } from "../../../renderer/shared/lib/theme/colorAlpha";
import type { ResolvedThemeTokens } from "../../../renderer/shared/lib/theme/themeTokens";

// Glass surfaces sit almost clear over the native material. A terminal cannot
// go that far: dense monospaced text needs a backdrop of its own, so it keeps a
// smoked tint of its theme background that darkens whatever sits behind it
// without hiding it. The opacity slider is deliberately not wired in, because
// it tunes overlay surfaces rather than this one.
const GLASS_TERMINAL_ALPHA = 0.3;

const terminalThemes: Record<BuiltInThemeId, ITheme> = {
    "axon-dark": {
        background: "#0e1018",
        foreground: "#c8d0e0",
        cursor: "#80c8e0",
        cursorAccent: "#0e1018",
        selectionBackground: "#1e243080",
        black: "#0a0c12",
        brightBlack: "#364050",
        red: "#d0909c",
        brightRed: "#d0909c",
        green: "#90c8a0",
        brightGreen: "#90c8a0",
        yellow: "#d4b878",
        brightYellow: "#d4b878",
        blue: "#b0a0d8",
        brightBlue: "#b0a0d8",
        magenta: "#d0a888",
        brightMagenta: "#d0a888",
        cyan: "#80c8e0",
        brightCyan: "#80c8e0",
        white: "#c8d0e0",
        brightWhite: "#dce4f0",
    },
    "axon-black": {
        background: "#000000",
        foreground: "#e8e8e8",
        cursor: "#ffffff",
        cursorAccent: "#000000",
        selectionBackground: "#264f7880",
        black: "#000000",
        brightBlack: "#666666",
        red: "#e06c75",
        brightRed: "#ff8fa3",
        green: "#98c379",
        brightGreen: "#b4e39b",
        yellow: "#e5c07b",
        brightYellow: "#f0d58a",
        blue: "#61afef",
        brightBlue: "#80cfff",
        magenta: "#c678dd",
        brightMagenta: "#d6a8ff",
        cyan: "#56b6c2",
        brightCyan: "#73daca",
        white: "#e8e8e8",
        brightWhite: "#ffffff",
    },
    "axon-white": {
        background: "#ffffff",
        foreground: "#171717",
        cursor: "#000000",
        cursorAccent: "#ffffff",
        selectionBackground: "#add6ff99",
        black: "#171717",
        brightBlack: "#666666",
        red: "#942d4c",
        brightRed: "#b33a5b",
        green: "#356b2f",
        brightGreen: "#47883f",
        yellow: "#705000",
        brightYellow: "#8a6500",
        blue: "#005d8c",
        brightBlue: "#0878ad",
        magenta: "#743b94",
        brightMagenta: "#9252b3",
        cyan: "#14645d",
        brightCyan: "#1d7e75",
        white: "#e6e6e6",
        brightWhite: "#ffffff",
    },
    "axon-moonlight": {
        background: "#111827",
        foreground: "#d7deea",
        cursor: "#84d2f6",
        cursorAccent: "#111827",
        selectionBackground: "#2b3f5f88",
        black: "#0b1220",
        brightBlack: "#526179",
        red: "#f28b98",
        brightRed: "#ffb3bc",
        green: "#9ad6a7",
        brightGreen: "#b7ecc2",
        yellow: "#e6c681",
        brightYellow: "#f4d99f",
        blue: "#84d2f6",
        brightBlue: "#a8e0ff",
        magenta: "#c7a6ff",
        brightMagenta: "#ddc6ff",
        cyan: "#79d5cf",
        brightCyan: "#9de8e2",
        white: "#d7deea",
        brightWhite: "#f2f6fb",
    },
    "axon-parchment": {
        background: "#f2e5bcff",
        foreground: "#282828ff",
        cursor: "#0b6678ff",
        cursorAccent: "#f2e5bcff",
        selectionBackground: "#0b66783d",
        black: "#282828ff",
        brightBlack: "#73675eff",
        red: "#9d0308ff",
        brightRed: "#db8b7aff",
        green: "#797410ff",
        brightGreen: "#bfb787ff",
        yellow: "#b57615ff",
        brightYellow: "#e2b88bff",
        blue: "#0b6678ff",
        brightBlue: "#8fb0baff",
        magenta: "#8f3e71ff",
        brightMagenta: "#c76da0ff",
        cyan: "#437b59ff",
        brightCyan: "#9fbca8ff",
        white: "#f2e5bcff",
        brightWhite: "#f2e5bcff",
    },
    sora: {
        background: "#10131a",
        foreground: "#d4dae7",
        cursor: "#7cc7d8",
        cursorAccent: "#10131a",
        selectionBackground: "#28304488",
        black: "#0a0d12",
        brightBlack: "#4b5565",
        red: "#f08c92",
        brightRed: "#ffadb1",
        green: "#8bd49c",
        brightGreen: "#a6e3b4",
        yellow: "#e5c07b",
        brightYellow: "#f2d69b",
        blue: "#8fb7ff",
        brightBlue: "#abc8ff",
        magenta: "#d7a3ff",
        brightMagenta: "#e4bdff",
        cyan: "#7cc7d8",
        brightCyan: "#9ee0ec",
        white: "#d4dae7",
        brightWhite: "#f0f4fb",
    },
    "catppuccin-mocha": {
        background: "#1e1e2e",
        foreground: "#cdd6f4",
        cursor: "#f5e0dc",
        cursorAccent: "#1e1e2e",
        selectionBackground: "#585b7088",
        black: "#11111b",
        brightBlack: "#585b70",
        red: "#f38ba8",
        brightRed: "#f38ba8",
        green: "#a6e3a1",
        brightGreen: "#a6e3a1",
        yellow: "#f9e2af",
        brightYellow: "#f9e2af",
        blue: "#89b4fa",
        brightBlue: "#89b4fa",
        magenta: "#cba6f7",
        brightMagenta: "#cba6f7",
        cyan: "#94e2d5",
        brightCyan: "#94e2d5",
        white: "#cdd6f4",
        brightWhite: "#f5e0dc",
    },
    "zed-dark": {
        background: "#111316",
        foreground: "#d6d9df",
        cursor: "#7cc7e8",
        cursorAccent: "#111316",
        selectionBackground: "#2f3a4588",
        black: "#0d0f12",
        brightBlack: "#4d5562",
        red: "#ff9aa2",
        brightRed: "#ffb2b8",
        green: "#9fd68b",
        brightGreen: "#b7e8a6",
        yellow: "#e7c07a",
        brightYellow: "#f3d394",
        blue: "#7cc7e8",
        brightBlue: "#99d7f2",
        magenta: "#d7b7ff",
        brightMagenta: "#e2c8ff",
        cyan: "#72d0c9",
        brightCyan: "#95e3dd",
        white: "#d6d9df",
        brightWhite: "#f3f5f8",
    },
    "ayu-dark": {
        background: "#0d1016",
        foreground: "#bfbdb6",
        cursor: "#5ac1fe",
        cursorAccent: "#0d1016",
        selectionBackground: "#5ac1fe3d",
        black: "#0d1016",
        brightBlack: "#545557",
        red: "#ef7177",
        brightRed: "#83353b",
        green: "#aad84c",
        brightGreen: "#567627",
        yellow: "#feb454",
        brightYellow: "#92582b",
        blue: "#5ac1fe",
        brightBlue: "#27618c",
        magenta: "#39bae5",
        brightMagenta: "#205a78",
        cyan: "#95e5cb",
        brightCyan: "#4c806f",
        white: "#bfbdb6",
        brightWhite: "#bfbdb6",
    },
    "ayu-light": {
        background: "#fcfcfc",
        foreground: "#5c6166",
        cursor: "#3b9ee5",
        cursorAccent: "#fcfcfc",
        selectionBackground: "#3b9ee53d",
        black: "#fcfcfc",
        brightBlack: "#bcbec0",
        red: "#ef7271",
        brightRed: "#febab6",
        green: "#85b304",
        brightGreen: "#c7d98f",
        yellow: "#f1ad49",
        brightYellow: "#fed5a3",
        blue: "#3b9ee5",
        brightBlue: "#abcdf2",
        magenta: "#55b4d3",
        brightMagenta: "#b1d8e8",
        cyan: "#4dbf99",
        brightCyan: "#ace0cb",
        white: "#5c6166",
        brightWhite: "#5c6166",
    },
    "ayu-mirage": {
        background: "#242835",
        foreground: "#cccac2",
        cursor: "#72cffe",
        cursorAccent: "#242835",
        selectionBackground: "#72cffe3d",
        black: "#242835",
        brightBlack: "#67696e",
        red: "#f18779",
        brightRed: "#833f3c",
        green: "#d5fe80",
        brightGreen: "#75993c",
        yellow: "#fecf72",
        brightYellow: "#937237",
        blue: "#72cffe",
        brightBlue: "#336d8d",
        magenta: "#5bcde5",
        brightMagenta: "#2b6c7b",
        cyan: "#95e6cb",
        brightCyan: "#4c806f",
        white: "#cccac2",
        brightWhite: "#cccac2",
    },
    "one-dark": {
        background: "#282c33ff",
        foreground: "#c8ccd4ff",
        cursor: "#74ade8ff",
        cursorAccent: "#282c33ff",
        selectionBackground: "#74ade83d",
        black: "#282c33ff",
        brightBlack: "#525561ff",
        red: "#d07277ff",
        brightRed: "#673a3cff",
        green: "#a1c181ff",
        brightGreen: "#4d6140ff",
        yellow: "#dec184ff",
        brightYellow: "#786441ff",
        blue: "#74ade8ff",
        brightBlue: "#385378ff",
        magenta: "#be5046ff",
        brightMagenta: "#5e2b26ff",
        cyan: "#6eb4bfff",
        brightCyan: "#3a565bff",
        white: "#c8ccd4ff",
        brightWhite: "#c8ccd4ff",
    },
    "one-light": {
        background: "#fafafaff",
        foreground: "#383a41ff",
        cursor: "#5c78e2ff",
        cursorAccent: "#fafafaff",
        selectionBackground: "#5c78e23d",
        black: "#fafafaff",
        brightBlack: "#aaaaaaff",
        red: "#d36151ff",
        brightRed: "#f0b0a4ff",
        green: "#669f59ff",
        brightGreen: "#b2cfa9ff",
        yellow: "#dec184ff",
        brightYellow: "#f1dfc1ff",
        blue: "#5c78e2ff",
        brightBlue: "#b5baf2ff",
        magenta: "#984ea5ff",
        brightMagenta: "#cea6d3ff",
        cyan: "#3a82b7ff",
        brightCyan: "#a3bedaff",
        white: "#383a41ff",
        brightWhite: "#383a41ff",
    },
    "solarized-dark": {
        background: "#002a35ff",
        foreground: "#fdf6e3ff",
        cursor: "#278ad1ff",
        cursorAccent: "#002a35ff",
        selectionBackground: "#278ad13d",
        black: "#002a35ff",
        brightBlack: "#5c7279ff",
        red: "#dc3330ff",
        brightRed: "#7d181cff",
        green: "#849903ff",
        brightGreen: "#434a10ff",
        yellow: "#b58902ff",
        brightYellow: "#5d430fff",
        blue: "#278ad1ff",
        brightBlue: "#214365ff",
        magenta: "#d33781ff",
        brightMagenta: "#6f1f3fff",
        cyan: "#2ba198ff",
        brightCyan: "#204e4aff",
        white: "#fdf6e3ff",
        brightWhite: "#fdf6e3ff",
    },
    "solarized-light": {
        background: "#fdf6e3ff",
        foreground: "#002a35ff",
        cursor: "#288bd1ff",
        cursorAccent: "#fdf6e3ff",
        selectionBackground: "#288bd13d",
        black: "#fdf6e3ff",
        brightBlack: "#7b8e91ff",
        red: "#dc3330ff",
        brightRed: "#faa091ff",
        green: "#849903ff",
        brightGreen: "#c6cb8bff",
        yellow: "#b58903ff",
        brightYellow: "#e0c189ff",
        blue: "#288bd1ff",
        brightBlue: "#a5c3e9ff",
        magenta: "#d33781ff",
        brightMagenta: "#f0a2beff",
        cyan: "#2ba198ff",
        brightCyan: "#9fd0cbff",
        white: "#002a35ff",
        brightWhite: "#002a35ff",
    },
};

const xtermThemeColorKeys = new Set<keyof ITheme>([
    "background",
    "foreground",
    "cursor",
    "cursorAccent",
    "selectionBackground",
    "selectionForeground",
    "selectionInactiveBackground",
    "scrollbarSliderBackground",
    "scrollbarSliderHoverBackground",
    "scrollbarSliderActiveBackground",
    "overviewRulerBorder",
    "black",
    "red",
    "green",
    "yellow",
    "blue",
    "magenta",
    "cyan",
    "white",
    "brightBlack",
    "brightRed",
    "brightGreen",
    "brightYellow",
    "brightBlue",
    "brightMagenta",
    "brightCyan",
    "brightWhite",
]);

function toXtermThemeColorKey(contributedKey: string) {
    const keyWithoutNamespace = contributedKey
        .replace(/^terminalCursor\.foreground$/, "cursor")
        .replace(/^terminalCursor\.background$/, "cursorAccent")
        .replace(/^terminal\./, "")
        .replace(/^ansi\./, "")
        .replace(/^ansi(?=[A-Z])/, "");
    const camelCaseKey = keyWithoutNamespace
        .replace(/[._-]([a-z])/g, (_, character: string) =>
            character.toUpperCase(),
        )
        .replace(/^./, (character) => character.toLowerCase());

    return xtermThemeColorKeys.has(camelCaseKey as keyof ITheme)
        ? (camelCaseKey as keyof ITheme)
        : null;
}

function resolveContributedTerminalTheme(
    terminalColors: Readonly<Record<string, string>>,
) {
    const theme: ITheme = {};

    // Theme packages arrive in Axon, Zed, and VS Code naming forms. They all
    // describe the same xterm palette, so normalize their namespaces and casing
    // at this boundary instead of making extension authors duplicate palettes in
    // an Axon-only format. Unknown and unsupported keys remain harmless.
    for (const [contributedKey, color] of Object.entries(terminalColors)) {
        const xtermKey = toXtermThemeColorKey(contributedKey);
        if (!xtermKey) continue;
        Object.assign(theme, { [xtermKey]: color });
    }

    return theme;
}

export function getTerminalOptions(
    editorSettings: EditorSettings,
    themeTokens: ResolvedThemeTokens,
    terminalColors: Readonly<Record<string, string>> = {},
) {
    // The xterm palette is derived from the active Axon theme, but the terminal
    // background/foreground tokens still win at the end. That lets theme authors
    // tune the shell surface without duplicating every ANSI color entry.
    const theme =
        terminalThemes[editorSettings.themeId as BuiltInThemeId] ??
        terminalThemes["axon-dark"];
    const contributedTheme = resolveContributedTerminalTheme(terminalColors);

    const surfaceBackground =
        editorSettings.appGlassMode === "off"
            ? themeTokens["terminal.background"]
            : colorWithAlpha(
                  themeTokens["terminal.background"],
                  GLASS_TERMINAL_ALPHA,
              );

    return {
        // The panel wrapper paints this tint, not xterm: the wrapper also colors
        // the header strip, and stacking the same alpha on both layers compounds
        // into an almost opaque surface that hides the material behind it.
        surfaceBackground,
        theme: {
            ...theme,
            ...contributedTheme,
            // Clearing the canvas lets the wrapper's frosted tint (and with it the
            // native material) show through the cells instead of one flat rectangle.
            // Keep the theme RGB channels in the transparent colour so OSC 11
            // background queries still report the real terminal theme.
            background:
                editorSettings.appGlassMode === "off"
                    ? surfaceBackground
                    : colorWithAlpha(themeTokens["terminal.background"], 0),
            foreground: themeTokens["terminal.foreground"],
        },
        fontFamily: editorFontStack(editorSettings.fontFamily),
        fontWeight: editorSettings.fontWeight,
        fontSize: Math.max(10, editorSettings.fontSize - 1),
        lineHeight: Math.max(
            1,
            editorSettings.lineHeight / editorSettings.fontSize,
        ),
    };
}
