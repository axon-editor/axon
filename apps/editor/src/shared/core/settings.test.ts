/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    DEFAULT_SETTINGS,
    EDITOR_FONT_FAMILIES,
    UI_FONT_FAMILIES,
    getAvailableAppGlassModes,
    normalizeSettings,
} from "./settings";

describe("font settings", () => {
    it("offers every editor font as a UI font", () => {
        const uiFonts = new Set<string>(UI_FONT_FAMILIES);

        for (const fontFamily of EDITOR_FONT_FAMILIES) {
            expect(uiFonts.has(fontFamily)).toBe(true);
        }
    });

    it("preserves built-in and imported editor font selections", () => {
        expect(
            normalizeSettings({ editor: { fontFamily: "Fira Code" } }).editor
                .fontFamily,
        ).toBe("Fira Code");
        expect(
            normalizeSettings({ editor: { fontFamily: "Gorden Custom Mono" } })
                .editor.fontFamily,
        ).toBe("Gorden Custom Mono");
    });

    it("uses Axon Mono only when the editor font setting is empty", () => {
        expect(
            normalizeSettings({ editor: { fontFamily: "   " } }).editor
                .fontFamily,
        ).toBe(DEFAULT_SETTINGS.editor.fontFamily);
    });
});

describe("Vim keybinding settings", () => {
    it("defaults Vim keybindings off", () => {
        expect(DEFAULT_SETTINGS.editor.vimModeEnabled).toBe(false);
        expect(normalizeSettings({ editor: {} }).editor.vimModeEnabled).toBe(
            false,
        );
    });

    it("preserves an explicit Vim keybindings preference", () => {
        expect(
            normalizeSettings({ editor: { vimModeEnabled: true } }).editor
                .vimModeEnabled,
        ).toBe(true);
        expect(
            normalizeSettings({ editor: { vimModeEnabled: false } }).editor
                .vimModeEnabled,
        ).toBe(false);
    });
});

describe("editor formatting settings", () => {
    it("preserves auto-save and defaults it off for older settings", () => {
        expect(
            normalizeSettings({ editor: { autoSave: true } }).editor.autoSave,
        ).toBe(true);
        expect(normalizeSettings({ editor: {} }).editor.autoSave).toBe(false);
    });

    it("keeps project Prettier indentation opt-in for existing and new settings", () => {
        expect(DEFAULT_SETTINGS.editor.prettierIndentationEnabled).toBe(false);
        expect(
            normalizeSettings({ editor: {} }).editor.prettierIndentationEnabled,
        ).toBe(false);
        expect(
            normalizeSettings({ editor: { prettierIndentationEnabled: true } })
                .editor.prettierIndentationEnabled,
        ).toBe(true);
    });

    it("keeps the default icon theme when older settings omit one", () => {
        expect(normalizeSettings({ editor: {} }).editor.iconThemeId).toBe(
            DEFAULT_SETTINGS.editor.iconThemeId,
        );
        expect(
            normalizeSettings({ editor: { iconThemeId: "ghosty-icons" } })
                .editor.iconThemeId,
        ).toBe("ghosty-icons");
    });

    it("preserves explicit indentation and guide preferences", () => {
        const settings = normalizeSettings({
            editor: {
                tabSize: 4,
                insertSpaces: false,
                detectIndentation: false,
                codePaddingLeft: 32,
                codePaddingTop: 28,
                indentationGuidesEnabled: false,
                highlightActiveIndentationGuide: false,
                activeLineHighlightEnabled: false,
                bracketPairGuidesEnabled: false,
                bracketPairHorizontalGuidesEnabled: false,
                occurrenceHighlightOutlinesEnabled: false,
            },
        });

        expect(settings.editor).toMatchObject({
            tabSize: 4,
            insertSpaces: false,
            detectIndentation: false,
            codePaddingLeft: 32,
            codePaddingTop: 28,
            indentationGuidesEnabled: false,
            highlightActiveIndentationGuide: false,
            activeLineHighlightEnabled: false,
            bracketPairGuidesEnabled: false,
            bracketPairHorizontalGuidesEnabled: false,
            occurrenceHighlightOutlinesEnabled: false,
        });
    });

    it("defaults the quiet surface decorations off", () => {
        expect(DEFAULT_SETTINGS.editor.activeLineHighlightEnabled).toBe(false);
        expect(DEFAULT_SETTINGS.editor.bracketPairHorizontalGuidesEnabled).toBe(
            false,
        );
        expect(DEFAULT_SETTINGS.editor.occurrenceHighlightOutlinesEnabled).toBe(
            false,
        );
    });

    it("clamps numeric layout values and defaults invalid toggles", () => {
        const settings = normalizeSettings({
            editor: {
                tabSize: 99,
                codePaddingLeft: -20,
                codePaddingTop: 900,
                insertSpaces: "yes",
                detectIndentation: null,
            },
        });

        expect(settings.editor.tabSize).toBe(8);
        expect(settings.editor.codePaddingLeft).toBe(0);
        expect(settings.editor.codePaddingTop).toBe(64);
        expect(settings.editor.insertSpaces).toBe(
            DEFAULT_SETTINGS.editor.insertSpaces,
        );
        expect(settings.editor.detectIndentation).toBe(
            DEFAULT_SETTINGS.editor.detectIndentation,
        );
    });
});

describe("application glass settings", () => {
    it("offers Live Glass only on Windows", () => {
        expect(getAvailableAppGlassModes("darwin")).toEqual(["off", "system"]);
        expect(getAvailableAppGlassModes("linux")).toEqual(["off", "system"]);
        expect(getAvailableAppGlassModes("win32")).toEqual([
            "off",
            "system",
            "live",
        ]);
    });

    it("preserves explicit native glass modes", () => {
        expect(
            normalizeSettings({ editor: { appGlassMode: "live" } }).editor
                .appGlassMode,
        ).toBe("live");
    });

    it("migrates the previous transparency toggle to system glass", () => {
        expect(
            normalizeSettings({ editor: { appTransparency: true } }).editor
                .appGlassMode,
        ).toBe("system");
        expect(
            normalizeSettings({ editor: { appTransparency: false } }).editor
                .appGlassMode,
        ).toBe("off");
    });
});

describe("editor suggestion settings", () => {
    it("preserves explicit completion preferences", () => {
        const settings = normalizeSettings({
            editor: {
                quickSuggestionsEnabled: false,
                triggerCharacterSuggestionsEnabled: false,
                suggestionPreviewEnabled: false,
                wordBasedSuggestionsEnabled: false,
                snippetsPreventQuickSuggestions: true,
                suggestShowInlineDetails: false,
                suggestShowStatusBar: true,
            },
        });

        expect(settings.editor).toMatchObject({
            quickSuggestionsEnabled: false,
            triggerCharacterSuggestionsEnabled: false,
            suggestionPreviewEnabled: false,
            wordBasedSuggestionsEnabled: false,
            snippetsPreventQuickSuggestions: true,
            suggestShowInlineDetails: false,
            suggestShowStatusBar: true,
        });
    });

    it("keeps suggestions enabled when older settings omit the preferences", () => {
        const settings = normalizeSettings({ editor: {} });

        expect(settings.editor.quickSuggestionsEnabled).toBe(true);
        expect(settings.editor.triggerCharacterSuggestionsEnabled).toBe(true);
        expect(settings.editor.suggestionPreviewEnabled).toBe(true);
        expect(settings.editor.wordBasedSuggestionsEnabled).toBe(true);
        expect(settings.editor.snippetsPreventQuickSuggestions).toBe(false);
        expect(settings.editor.suggestShowInlineDetails).toBe(true);
        expect(settings.editor.suggestShowStatusBar).toBe(false);
    });
});

describe("AI settings", () => {
    it("preserves explicit inline completion preferences", () => {
        expect(
            normalizeSettings({ ai: { inlineCompletionsEnabled: false } }).ai
                .inlineCompletionsEnabled,
        ).toBe(false);
    });

    it("enables inline completions for older AI settings", () => {
        expect(normalizeSettings({ ai: {} }).ai.inlineCompletionsEnabled).toBe(
            true,
        );
    });

    it("preserves an explicit command permission mode", () => {
        expect(
            normalizeSettings({ ai: { commandPermissionMode: "auto" } }).ai
                .commandPermissionMode,
        ).toBe("auto");
    });

    it("falls back to the allowlist command mode for older AI settings", () => {
        expect(normalizeSettings({ ai: {} }).ai.commandPermissionMode).toBe(
            "allowlist",
        );
    });

    it("rejects an unknown command permission mode", () => {
        expect(
            normalizeSettings({ ai: { commandPermissionMode: "always" } }).ai
                .commandPermissionMode,
        ).toBe("allowlist");
    });
});

describe("line trace settings", () => {
    it("preserves an explicit disabled preference", () => {
        const settings = normalizeSettings({
            editor: { lineTraceEnabled: false },
        });

        expect(settings.editor.lineTraceEnabled).toBe(false);
    });

    it("enables line trace for older settings", () => {
        expect(normalizeSettings({ editor: {} }).editor.lineTraceEnabled).toBe(
            true,
        );
    });
});

describe("remember expanded folders settings", () => {
    it("preserves an explicit disabled preference", () => {
        const settings = normalizeSettings({
            editor: { rememberExpandedFolders: false },
        });

        expect(settings.editor.rememberExpandedFolders).toBe(false);
    });

    it("keeps remembering expanded folders for older settings", () => {
        expect(
            normalizeSettings({ editor: {} }).editor.rememberExpandedFolders,
        ).toBe(true);
    });
});

describe("zen workspace tree settings", () => {
    it("preserves an explicit sidebar surface", () => {
        expect(
            normalizeSettings({
                editor: { zenWorkspaceTreeSurface: "sidebar" },
            }).editor.zenWorkspaceTreeSurface,
        ).toBe("sidebar");
    });

    it("uses the overlay modal for older or invalid settings", () => {
        expect(
            normalizeSettings({ editor: {} }).editor.zenWorkspaceTreeSurface,
        ).toBe("modal");
        expect(
            normalizeSettings({
                editor: { zenWorkspaceTreeSurface: "window" },
            }).editor.zenWorkspaceTreeSurface,
        ).toBe("modal");
    });
});

describe("editor hover settings", () => {
    it("preserves an explicit bottom placement", () => {
        expect(
            normalizeSettings({ editor: { hoverPlacement: "bottom" } }).editor
                .hoverPlacement,
        ).toBe("bottom");
    });

    it("prefers the top for older or invalid settings", () => {
        expect(normalizeSettings({ editor: {} }).editor.hoverPlacement).toBe(
            "top",
        );
        expect(
            normalizeSettings({ editor: { hoverPlacement: "side" } }).editor
                .hoverPlacement,
        ).toBe("top");
    });
});

describe("terminal settings", () => {
    it("preserves an explicit GPU acceleration mode", () => {
        expect(
            normalizeSettings({ terminal: { gpuAcceleration: "off" } }).terminal
                .gpuAcceleration,
        ).toBe("off");
    });

    it("uses automatic GPU detection for older or invalid settings", () => {
        expect(normalizeSettings({}).terminal.gpuAcceleration).toBe("auto");
        expect(
            normalizeSettings({ terminal: { gpuAcceleration: "canvas" } })
                .terminal.gpuAcceleration,
        ).toBe("auto");
    });

    it("keeps command suggestions on unless the user turns them off", () => {
        expect(normalizeSettings({}).terminal.commandSuggestions).toBe(true);
        expect(
            normalizeSettings({ terminal: { commandSuggestions: false } })
                .terminal.commandSuggestions,
        ).toBe(false);
        expect(
            normalizeSettings({ terminal: { commandSuggestions: "yes" } })
                .terminal.commandSuggestions,
        ).toBe(true);
    });
});

describe("editor status and scrollbar settings", () => {
    it("keeps Git Graph and workspace totals as independent preferences", () => {
        const settings = normalizeSettings({
            editor: { showGitGraph: false, showWorkspaceStats: true },
        });

        expect(settings.editor.showGitGraph).toBe(false);
        expect(settings.editor.showWorkspaceStats).toBe(true);
    });

    it("migrates the legacy scrollbar marker toggle into editor scrollbar", () => {
        const settings = normalizeSettings({
            editor: { scrollbarMarkersEnabled: false },
        });

        expect(settings.editor.editorScrollbarEnabled).toBe(false);
    });

    it("keeps the editor scrollbar enabled for older settings", () => {
        expect(
            normalizeSettings({ editor: {} }).editor.editorScrollbarEnabled,
        ).toBe(true);
        expect(normalizeSettings({ editor: {} }).editor.showGitGraph).toBe(
            true,
        );
    });
});
