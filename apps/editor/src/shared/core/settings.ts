/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export const BUILT_IN_THEME_IDS = [
    "axon-dark",
    "axon-black",
    "axon-white",
    "axon-moonlight",
    "axon-parchment",
    "sora",
    "zed-dark",
    "catppuccin-mocha",
    "ayu-dark",
    "ayu-light",
    "ayu-mirage",
    "one-dark",
    "one-light",
    "solarized-dark",
    "solarized-light",
] as const;

export type BuiltInThemeId = (typeof BUILT_IN_THEME_IDS)[number];
export type ThemeId = BuiltInThemeId | string;
export const DEFAULT_THEME_ID: BuiltInThemeId = "axon-black";
export const DEFAULT_ICON_THEME_ID = "catppuccin-icons";

export const AI_PROVIDER_IDS = ["local"] as const;

export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

export const EDITOR_FONT_FAMILIES = [
    ".AxonMono",
    ".ZedMono",
    "Axon Mono",
    "Lilex",
    "IBM Plex Mono",
    "JetBrains Mono",
    "Fira Code",
    "Geist Mono",
    "Cascadia Code",
    "Berkeley Mono",
    "Monaspace Neon NF",
    "Monaspace Argon NF",
    "Monaspace Krypton NF",
    "Monaspace Radon NF",
    "Monaspace Xenon NF",
    "SF Mono",
    "Menlo",
    "Monaco",
] as const;

export const UI_FONT_FAMILIES = [
    ".AxonSans",
    ".ZedSans",
    "system-ui",
    ...EDITOR_FONT_FAMILIES,
] as const;

export type UiFontFamily = (typeof UI_FONT_FAMILIES)[number];
export type EditorFontFamily = (typeof EDITOR_FONT_FAMILIES)[number];

export const FONT_PRESET_IDS = [
    "axon-default",
    "zed-like",
    "jetbrains-mono",
    "sf-mono",
    "fira-code",
    "geist-mono",
    "cascadia-code",
    "berkeley-mono",
    "monaspace-neon-nerd",
    "apathy-ocean",
] as const;

export type FontPresetId = (typeof FONT_PRESET_IDS)[number];
export const EDITOR_BACKGROUND_IMAGE_FITS = [
    "cover",
    "contain",
    "fill",
    "center",
    "tile",
] as const;

export type EditorBackgroundImageFit =
    (typeof EDITOR_BACKGROUND_IMAGE_FITS)[number];

export const APP_GLASS_MODES = ["off", "system", "live"] as const;
export type AppGlassMode = (typeof APP_GLASS_MODES)[number];

// Live Glass maps to Windows Acrylic while System Glass maps to Mica. Other
// platforms only have one native material, so exposing Live there would offer
// two settings that do the same thing.
export function getAvailableAppGlassModes(platform: string): AppGlassMode[] {
    return APP_GLASS_MODES.filter(
        (mode) => mode !== "live" || platform === "win32",
    );
}

export const EDITOR_MULTI_CURSOR_MODIFIERS = ["alt", "ctrlCmd"] as const;
export type EditorMultiCursorModifier =
    (typeof EDITOR_MULTI_CURSOR_MODIFIERS)[number];

export const EDITOR_HOVER_PLACEMENTS = ["top", "bottom"] as const;
export type EditorHoverPlacement = (typeof EDITOR_HOVER_PLACEMENTS)[number];

export const EDITOR_CURSOR_STYLES = [
    "line",
    "line-thin",
    "block",
    "block-outline",
    "underline",
    "underline-thin",
] as const;
export type EditorCursorStyle = (typeof EDITOR_CURSOR_STYLES)[number];

export const EDITOR_CURSOR_BLINKING = [
    "blink",
    "smooth",
    "phase",
    "expand",
    "solid",
] as const;
export type EditorCursorBlinking = (typeof EDITOR_CURSOR_BLINKING)[number];

export const TERMINAL_GPU_ACCELERATION_VALUES = ["auto", "on", "off"] as const;
export type TerminalGpuAcceleration =
    (typeof TERMINAL_GPU_ACCELERATION_VALUES)[number];

export const THEME_LABELS: Record<BuiltInThemeId, string> = {
    "axon-dark": "Axon Dark",
    "axon-black": "Axon Black",
    "axon-white": "Axon White",
    "axon-moonlight": "Axon Moonlight",
    "axon-parchment": "Axon Parchment",
    sora: "Sora",
    "zed-dark": "Zed Dark",
    "catppuccin-mocha": "Catppuccin Mocha",
    "ayu-dark": "Ayu Dark",
    "ayu-light": "Ayu Light",
    "ayu-mirage": "Ayu Mirage",
    "one-dark": "One Dark",
    "one-light": "One Light",
    "solarized-dark": "Solarized Dark",
    "solarized-light": "Solarized Light",
};

export const THEME_COLOR_TOKENS = [
    "background",
    "status_bar.background",
    "title_bar.background",
    "toolbar.background",
    "sidebar.background",
    "sidebar.hover_background",
    "sidebar.border",
    "tab.active_background",
    "panel.background",
    "panel.border",
    "panel.overlay_hover",
    "editor.foreground",
    "editor.background",
    "editor.gutter.background",
    "terminal.background",
    "terminal.foreground",
    "syntax.comment",
    "syntax.keyword",
    "syntax.string",
    "syntax.number",
    "syntax.type",
    "syntax.function",
    "syntax.method",
    "syntax.class",
    "syntax.interface",
    "syntax.variable",
    "syntax.parameter",
    "syntax.property",
    "syntax.constant",
    "syntax.operator",
    "syntax.bracket",
    "syntax.import",
    "syntax.tag",
    "syntax.attribute",
] as const;

export type ThemeColorToken = (typeof THEME_COLOR_TOKENS)[number];
export type ThemeOverride = Partial<Record<ThemeColorToken, string>>;

export interface CustomFont {
    family: string;
    url: string;
    path: string;
    weight?: number;
    style?: "normal" | "italic";
    stretch?: string;
}

export type EditorSettingsSurface = "tab" | "window";

export const ZEN_WORKSPACE_TREE_SURFACES = ["modal", "sidebar"] as const;

export type ZenWorkspaceTreeSurface =
    (typeof ZEN_WORKSPACE_TREE_SURFACES)[number];

export interface EditorSettings {
    fontPreset: FontPresetId;
    uiFontFamily: string;
    sidebarSide: EditorSidebarSide;
    openSettingsIn: EditorSettingsSurface;
    zenWorkspaceTreeSurface: ZenWorkspaceTreeSurface;
    themeId: ThemeId;
    iconThemeId: string;
    fontFamily: string;
    fontSize: number;
    lineHeight: number;
    fontWeight: number;
    fontLigatures: boolean;
    tabSize: number;
    insertSpaces: boolean;
    detectIndentation: boolean;
    codePaddingLeft: number;
    codePaddingTop: number;
    indentationGuidesEnabled: boolean;
    highlightActiveIndentationGuide: boolean;
    activeLineHighlightEnabled: boolean;
    bracketPairGuidesEnabled: boolean;
    bracketPairHorizontalGuidesEnabled: boolean;
    occurrenceHighlightOutlinesEnabled: boolean;
    appGlassMode: AppGlassMode;
    appBackgroundOpacity: number;
    appBackgroundBlur: number;
    backgroundImagePath: string;
    backgroundImageOpacity: number;
    backgroundImageBlur: number;
    backgroundImageFit: EditorBackgroundImageFit;
    breadcrumbsEnabled: boolean;
    hoverPlacement: EditorHoverPlacement;
    codeFoldingEnabled: boolean;
    emmetEnabled: boolean;
    vimModeEnabled: boolean;
    autoSave: boolean;
    formatOnSave: boolean;
    prettierIndentationEnabled: boolean;
    minimapEnabled: boolean;
    multiCursorModifier: EditorMultiCursorModifier;
    cursorStyle: EditorCursorStyle;
    cursorBlinking: EditorCursorBlinking;
    editorScrollbarEnabled: boolean;
    snippetsEnabled: boolean;
    stickyScrollEnabled: boolean;
    quickSuggestionsEnabled: boolean;
    triggerCharacterSuggestionsEnabled: boolean;
    suggestionPreviewEnabled: boolean;
    wordBasedSuggestionsEnabled: boolean;
    snippetsPreventQuickSuggestions: boolean;
    suggestShowInlineDetails: boolean;
    suggestShowStatusBar: boolean;
    showWorkspaceStats: boolean;
    showGitGraph: boolean;
    lineTraceEnabled: boolean;
    rememberExpandedFolders: boolean;
}

export interface AxonSettings {
    editor: EditorSettings;
    terminal: TerminalSettings;
    ai: AiSettings;
    planning: PlanningSettings;
    lsp: LspSettings;
    customFonts: CustomFont[];
    spotify: {
        clientId: string;
    };
}

export interface PlanningSettings {
    enabled: boolean;
    showInSidebar: boolean;
    sidebarSide: EditorSidebarSide;
    agentAccess: boolean;
    confirmAgentWrites: boolean;
    rememberOpenDocument: boolean;
}

export interface TerminalSettings {
    commandSuggestions: boolean;
    gpuAcceleration: TerminalGpuAcceleration;
}

export interface LspSettings {
    enabled: boolean;
    pythonVirtualEnvPath: string;
    pythonInterpreterPath: string;
}

export const AI_COMMAND_PERMISSION_MODES = [
    "ask",
    "allowlist",
    "auto",
] as const;

export type AiCommandPermissionMode =
    (typeof AI_COMMAND_PERMISSION_MODES)[number];

export interface AiSettings {
    enabled: boolean;
    provider: AiProviderId;
    model: string;
    apiKeyEnv: string;
    includeWorkspaceContext: boolean;
    inlineCompletionsEnabled: boolean;
    commandPermissionMode: AiCommandPermissionMode;
}

export type EditorSidebarSide = "left" | "right";

export const DEFAULT_SETTINGS: AxonSettings = {
    editor: {
        fontPreset: "axon-default",
        uiFontFamily: ".AxonSans",
        sidebarSide: "left",
        openSettingsIn: "tab",
        zenWorkspaceTreeSurface: "modal",
        themeId: DEFAULT_THEME_ID,
        iconThemeId: DEFAULT_ICON_THEME_ID,
        fontFamily: ".AxonMono",
        fontSize: 14,
        lineHeight: 22,
        fontWeight: 400,
        fontLigatures: true,
        tabSize: 2,
        insertSpaces: true,
        detectIndentation: true,
        codePaddingLeft: 10,
        codePaddingTop: 16,
        indentationGuidesEnabled: true,
        highlightActiveIndentationGuide: true,
        activeLineHighlightEnabled: false,
        bracketPairGuidesEnabled: true,
        bracketPairHorizontalGuidesEnabled: false,
        occurrenceHighlightOutlinesEnabled: false,
        appGlassMode: "off",
        appBackgroundOpacity: 0.88,
        appBackgroundBlur: 10,
        backgroundImagePath: "",
        backgroundImageOpacity: 0.14,
        backgroundImageBlur: 0,
        backgroundImageFit: "cover",
        breadcrumbsEnabled: true,
        hoverPlacement: "top",
        codeFoldingEnabled: true,
        emmetEnabled: true,
        vimModeEnabled: false,
        autoSave: false,
        formatOnSave: false,
        prettierIndentationEnabled: false,
        minimapEnabled: false,
        multiCursorModifier: "alt",
        cursorStyle: "line",
        cursorBlinking: "expand",
        editorScrollbarEnabled: true,
        snippetsEnabled: true,
        stickyScrollEnabled: true,
        quickSuggestionsEnabled: true,
        triggerCharacterSuggestionsEnabled: true,
        suggestionPreviewEnabled: true,
        wordBasedSuggestionsEnabled: true,
        snippetsPreventQuickSuggestions: false,
        suggestShowInlineDetails: true,
        suggestShowStatusBar: false,
        showWorkspaceStats: true,
        showGitGraph: true,
        lineTraceEnabled: true,
        rememberExpandedFolders: true,
    },
    terminal: {
        commandSuggestions: true,
        gpuAcceleration: "auto",
    },
    ai: {
        enabled: true,
        provider: "local",
        model: "axon-code",
        apiKeyEnv: "",
        includeWorkspaceContext: true,
        inlineCompletionsEnabled: true,
        commandPermissionMode: "allowlist",
    },
    planning: {
        enabled: true,
        showInSidebar: true,
        sidebarSide: "left",
        agentAccess: true,
        confirmAgentWrites: true,
        rememberOpenDocument: true,
    },
    lsp: {
        enabled: true,
        pythonVirtualEnvPath: "",
        pythonInterpreterPath: "",
    },
    customFonts: [],
    spotify: {
        clientId: "",
    },
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function isThemeId(value: unknown): value is ThemeId {
    return typeof value === "string" && value.trim().length > 0;
}

function isAiProviderId(value: unknown): value is AiProviderId {
    return (
        typeof value === "string" &&
        AI_PROVIDER_IDS.includes(value as AiProviderId)
    );
}

function isAiCommandPermissionMode(
    value: unknown,
): value is AiCommandPermissionMode {
    return (
        typeof value === "string" &&
        AI_COMMAND_PERMISSION_MODES.includes(value as AiCommandPermissionMode)
    );
}

function isFontPresetId(value: unknown): value is FontPresetId {
    return (
        typeof value === "string" &&
        FONT_PRESET_IDS.includes(value as FontPresetId)
    );
}

function isEditorBackgroundImageFit(
    value: unknown,
): value is EditorBackgroundImageFit {
    return (
        typeof value === "string" &&
        EDITOR_BACKGROUND_IMAGE_FITS.includes(value as EditorBackgroundImageFit)
    );
}

function isEditorMultiCursorModifier(
    value: unknown,
): value is EditorMultiCursorModifier {
    return (
        typeof value === "string" &&
        EDITOR_MULTI_CURSOR_MODIFIERS.includes(
            value as EditorMultiCursorModifier,
        )
    );
}

function isEditorHoverPlacement(value: unknown): value is EditorHoverPlacement {
    return (
        typeof value === "string" &&
        EDITOR_HOVER_PLACEMENTS.includes(value as EditorHoverPlacement)
    );
}

function isEditorCursorStyle(value: unknown): value is EditorCursorStyle {
    return (
        typeof value === "string" &&
        EDITOR_CURSOR_STYLES.includes(value as EditorCursorStyle)
    );
}

function isEditorCursorBlinking(value: unknown): value is EditorCursorBlinking {
    return (
        typeof value === "string" &&
        EDITOR_CURSOR_BLINKING.includes(value as EditorCursorBlinking)
    );
}

function isTerminalGpuAcceleration(
    value: unknown,
): value is TerminalGpuAcceleration {
    return (
        typeof value === "string" &&
        TERMINAL_GPU_ACCELERATION_VALUES.includes(
            value as TerminalGpuAcceleration,
        )
    );
}

function clampNumber(
    value: unknown,
    fallback: number,
    min: number,
    max: number,
) {
    if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, value));
}

function normalizeCustomFonts(value: unknown): CustomFont[] {
    if (!Array.isArray(value)) return DEFAULT_SETTINGS.customFonts;

    const seenFamilies = new Set<string>();
    return value
        .filter((font): font is Record<string, unknown> => isRecord(font))
        .map((font) => {
            const family =
                typeof font.family === "string" ? font.family.trim() : "";
            const url = typeof font.url === "string" ? font.url.trim() : "";
            const fontPath =
                typeof font.path === "string" ? font.path.trim() : "";
            if (!family || !url || !fontPath) return null;
            if (seenFamilies.has(family)) return null;
            seenFamilies.add(family);
            return { family, url, path: fontPath };
        })
        .filter((font): font is CustomFont => font !== null);
}

function isEditorSidebarSide(value: unknown): value is EditorSidebarSide {
    return value === "left" || value === "right";
}

function isEditorSettingsSurface(
    value: unknown,
): value is EditorSettingsSurface {
    return value === "tab" || value === "window";
}

function isZenWorkspaceTreeSurface(
    value: unknown,
): value is ZenWorkspaceTreeSurface {
    return ZEN_WORKSPACE_TREE_SURFACES.some((surface) => surface === value);
}

export function isAppGlassMode(value: unknown): value is AppGlassMode {
    return APP_GLASS_MODES.some((mode) => mode === value);
}

export function normalizeUiFontFamily(value: unknown) {
    if (typeof value !== "string" || !value.trim()) {
        return DEFAULT_SETTINGS.editor.uiFontFamily;
    }

    // Older releases exposed names that were not bundled. On machines without
    // those exact local fonts, every option silently rendered as system-ui and
    // appeared broken. These aliases preserve existing settings while routing
    // them to the real bundled faces used by the current picker.
    switch (value.trim()) {
        case ".AxonSans":
        case "Axon Sans":
        case "Inter":
            return ".AxonSans";
        case ".ZedSans":
        case "IBM Plex Sans":
            return ".ZedSans";
        case "SF Pro Text":
        case "system-ui":
            return "system-ui";
        default:
            return value.trim();
    }
}

export function normalizeSettings(value: unknown): AxonSettings {
    const root = isRecord(value) ? value : {};
    const editor = isRecord(root.editor) ? root.editor : {};
    const terminal = isRecord(root.terminal) ? root.terminal : {};
    const ai = isRecord(root.ai) ? root.ai : {};
    const planning = isRecord(root.planning) ? root.planning : {};
    const lsp = isRecord(root.lsp) ? root.lsp : {};

    const rawFontFamily =
        typeof editor.fontFamily === "string" ? editor.fontFamily.trim() : "";

    // Font availability belongs to Chromium's CSS font resolver, not settings
    // normalization. Axon can use a system-installed face or a custom font that
    // is registered after startup, so replacing a valid family name here makes
    // the picker lie: the selection briefly changes, then preview normalization
    // sends `.AxonMono` back to Monaco and persists that fallback. Preserve every
    // non-empty family and reserve the default only for missing settings.
    const fontFamily = rawFontFamily || DEFAULT_SETTINGS.editor.fontFamily;

    const uiFontFamily = normalizeUiFontFamily(editor.uiFontFamily);

    const aiModel =
        typeof ai.model === "string" && ai.model.trim()
            ? ai.model.trim()
            : DEFAULT_SETTINGS.ai.model;

    const apiKeyEnv =
        typeof ai.apiKeyEnv === "string" && ai.apiKeyEnv.trim()
            ? ai.apiKeyEnv.trim()
            : DEFAULT_SETTINGS.ai.apiKeyEnv;

    return {
        editor: {
            fontPreset: isFontPresetId(editor.fontPreset)
                ? editor.fontPreset
                : DEFAULT_SETTINGS.editor.fontPreset,
            uiFontFamily,
            sidebarSide: isEditorSidebarSide(editor.sidebarSide)
                ? editor.sidebarSide
                : DEFAULT_SETTINGS.editor.sidebarSide,
            openSettingsIn: isEditorSettingsSurface(editor.openSettingsIn)
                ? editor.openSettingsIn
                : DEFAULT_SETTINGS.editor.openSettingsIn,
            zenWorkspaceTreeSurface: isZenWorkspaceTreeSurface(
                editor.zenWorkspaceTreeSurface,
            )
                ? editor.zenWorkspaceTreeSurface
                : DEFAULT_SETTINGS.editor.zenWorkspaceTreeSurface,
            themeId: isThemeId(editor.themeId)
                ? editor.themeId
                : DEFAULT_SETTINGS.editor.themeId,
            iconThemeId:
                typeof editor.iconThemeId === "string" &&
                editor.iconThemeId.trim()
                    ? editor.iconThemeId.trim()
                    : DEFAULT_SETTINGS.editor.iconThemeId,
            fontFamily,
            fontSize: clampNumber(
                editor.fontSize,
                DEFAULT_SETTINGS.editor.fontSize,
                10,
                28,
            ),
            lineHeight: clampNumber(
                editor.lineHeight,
                DEFAULT_SETTINGS.editor.lineHeight,
                14,
                40,
            ),
            fontWeight: clampNumber(
                editor.fontWeight,
                DEFAULT_SETTINGS.editor.fontWeight,
                200,
                800,
            ),
            fontLigatures:
                typeof editor.fontLigatures === "boolean"
                    ? editor.fontLigatures
                    : DEFAULT_SETTINGS.editor.fontLigatures,
            tabSize: clampNumber(
                editor.tabSize,
                DEFAULT_SETTINGS.editor.tabSize,
                1,
                8,
            ),
            insertSpaces:
                typeof editor.insertSpaces === "boolean"
                    ? editor.insertSpaces
                    : DEFAULT_SETTINGS.editor.insertSpaces,
            detectIndentation:
                typeof editor.detectIndentation === "boolean"
                    ? editor.detectIndentation
                    : DEFAULT_SETTINGS.editor.detectIndentation,
            codePaddingLeft: clampNumber(
                editor.codePaddingLeft,
                DEFAULT_SETTINGS.editor.codePaddingLeft,
                0,
                64,
            ),
            codePaddingTop: clampNumber(
                editor.codePaddingTop,
                DEFAULT_SETTINGS.editor.codePaddingTop,
                0,
                64,
            ),
            indentationGuidesEnabled:
                typeof editor.indentationGuidesEnabled === "boolean"
                    ? editor.indentationGuidesEnabled
                    : DEFAULT_SETTINGS.editor.indentationGuidesEnabled,
            highlightActiveIndentationGuide:
                typeof editor.highlightActiveIndentationGuide === "boolean"
                    ? editor.highlightActiveIndentationGuide
                    : DEFAULT_SETTINGS.editor.highlightActiveIndentationGuide,
            activeLineHighlightEnabled:
                typeof editor.activeLineHighlightEnabled === "boolean"
                    ? editor.activeLineHighlightEnabled
                    : DEFAULT_SETTINGS.editor.activeLineHighlightEnabled,
            bracketPairGuidesEnabled:
                typeof editor.bracketPairGuidesEnabled === "boolean"
                    ? editor.bracketPairGuidesEnabled
                    : DEFAULT_SETTINGS.editor.bracketPairGuidesEnabled,
            bracketPairHorizontalGuidesEnabled:
                typeof editor.bracketPairHorizontalGuidesEnabled === "boolean"
                    ? editor.bracketPairHorizontalGuidesEnabled
                    : DEFAULT_SETTINGS.editor
                          .bracketPairHorizontalGuidesEnabled,
            occurrenceHighlightOutlinesEnabled:
                typeof editor.occurrenceHighlightOutlinesEnabled === "boolean"
                    ? editor.occurrenceHighlightOutlinesEnabled
                    : DEFAULT_SETTINGS.editor
                          .occurrenceHighlightOutlinesEnabled,
            appGlassMode: isAppGlassMode(editor.appGlassMode)
                ? editor.appGlassMode
                : editor.appTransparency === true
                  ? "system"
                  : DEFAULT_SETTINGS.editor.appGlassMode,
            appBackgroundOpacity: clampNumber(
                editor.appBackgroundOpacity,
                DEFAULT_SETTINGS.editor.appBackgroundOpacity,
                0.2,
                1,
            ),
            appBackgroundBlur: clampNumber(
                editor.appBackgroundBlur,
                DEFAULT_SETTINGS.editor.appBackgroundBlur,
                0,
                40,
            ),
            backgroundImagePath:
                typeof editor.backgroundImagePath === "string"
                    ? editor.backgroundImagePath.trim()
                    : DEFAULT_SETTINGS.editor.backgroundImagePath,
            backgroundImageOpacity: clampNumber(
                editor.backgroundImageOpacity,
                DEFAULT_SETTINGS.editor.backgroundImageOpacity,
                0,
                1,
            ),
            backgroundImageBlur: clampNumber(
                editor.backgroundImageBlur,
                DEFAULT_SETTINGS.editor.backgroundImageBlur,
                0,
                40,
            ),
            backgroundImageFit: isEditorBackgroundImageFit(
                editor.backgroundImageFit,
            )
                ? editor.backgroundImageFit
                : DEFAULT_SETTINGS.editor.backgroundImageFit,
            breadcrumbsEnabled:
                typeof editor.breadcrumbsEnabled === "boolean"
                    ? editor.breadcrumbsEnabled
                    : DEFAULT_SETTINGS.editor.breadcrumbsEnabled,
            hoverPlacement: isEditorHoverPlacement(editor.hoverPlacement)
                ? editor.hoverPlacement
                : DEFAULT_SETTINGS.editor.hoverPlacement,
            codeFoldingEnabled:
                typeof editor.codeFoldingEnabled === "boolean"
                    ? editor.codeFoldingEnabled
                    : DEFAULT_SETTINGS.editor.codeFoldingEnabled,
            emmetEnabled:
                typeof editor.emmetEnabled === "boolean"
                    ? editor.emmetEnabled
                    : DEFAULT_SETTINGS.editor.emmetEnabled,
            vimModeEnabled:
                typeof editor.vimModeEnabled === "boolean"
                    ? editor.vimModeEnabled
                    : DEFAULT_SETTINGS.editor.vimModeEnabled,
            autoSave:
                typeof editor.autoSave === "boolean"
                    ? editor.autoSave
                    : DEFAULT_SETTINGS.editor.autoSave,
            formatOnSave:
                typeof editor.formatOnSave === "boolean"
                    ? editor.formatOnSave
                    : DEFAULT_SETTINGS.editor.formatOnSave,
            // Project Prettier indentation changes the output of formatting for
            // existing workspaces, so it stays opt-in until the user turns it on.
            prettierIndentationEnabled:
                typeof editor.prettierIndentationEnabled === "boolean"
                    ? editor.prettierIndentationEnabled
                    : DEFAULT_SETTINGS.editor.prettierIndentationEnabled,
            minimapEnabled:
                typeof editor.minimapEnabled === "boolean"
                    ? editor.minimapEnabled
                    : DEFAULT_SETTINGS.editor.minimapEnabled,
            multiCursorModifier: isEditorMultiCursorModifier(
                editor.multiCursorModifier,
            )
                ? editor.multiCursorModifier
                : DEFAULT_SETTINGS.editor.multiCursorModifier,
            cursorStyle: isEditorCursorStyle(editor.cursorStyle)
                ? editor.cursorStyle
                : DEFAULT_SETTINGS.editor.cursorStyle,
            cursorBlinking: isEditorCursorBlinking(editor.cursorBlinking)
                ? editor.cursorBlinking
                : DEFAULT_SETTINGS.editor.cursorBlinking,
            editorScrollbarEnabled:
                typeof editor.editorScrollbarEnabled === "boolean"
                    ? editor.editorScrollbarEnabled
                    : typeof editor.scrollbarMarkersEnabled === "boolean"
                      ? editor.scrollbarMarkersEnabled
                      : DEFAULT_SETTINGS.editor.editorScrollbarEnabled,
            snippetsEnabled:
                typeof editor.snippetsEnabled === "boolean"
                    ? editor.snippetsEnabled
                    : DEFAULT_SETTINGS.editor.snippetsEnabled,
            stickyScrollEnabled:
                typeof editor.stickyScrollEnabled === "boolean"
                    ? editor.stickyScrollEnabled
                    : DEFAULT_SETTINGS.editor.stickyScrollEnabled,
            quickSuggestionsEnabled:
                typeof editor.quickSuggestionsEnabled === "boolean"
                    ? editor.quickSuggestionsEnabled
                    : DEFAULT_SETTINGS.editor.quickSuggestionsEnabled,
            triggerCharacterSuggestionsEnabled:
                typeof editor.triggerCharacterSuggestionsEnabled === "boolean"
                    ? editor.triggerCharacterSuggestionsEnabled
                    : DEFAULT_SETTINGS.editor
                          .triggerCharacterSuggestionsEnabled,
            suggestionPreviewEnabled:
                typeof editor.suggestionPreviewEnabled === "boolean"
                    ? editor.suggestionPreviewEnabled
                    : DEFAULT_SETTINGS.editor.suggestionPreviewEnabled,
            wordBasedSuggestionsEnabled:
                typeof editor.wordBasedSuggestionsEnabled === "boolean"
                    ? editor.wordBasedSuggestionsEnabled
                    : DEFAULT_SETTINGS.editor.wordBasedSuggestionsEnabled,
            snippetsPreventQuickSuggestions:
                typeof editor.snippetsPreventQuickSuggestions === "boolean"
                    ? editor.snippetsPreventQuickSuggestions
                    : DEFAULT_SETTINGS.editor.snippetsPreventQuickSuggestions,
            suggestShowInlineDetails:
                typeof editor.suggestShowInlineDetails === "boolean"
                    ? editor.suggestShowInlineDetails
                    : DEFAULT_SETTINGS.editor.suggestShowInlineDetails,
            suggestShowStatusBar:
                typeof editor.suggestShowStatusBar === "boolean"
                    ? editor.suggestShowStatusBar
                    : DEFAULT_SETTINGS.editor.suggestShowStatusBar,
            showWorkspaceStats:
                typeof editor.showWorkspaceStats === "boolean"
                    ? editor.showWorkspaceStats
                    : DEFAULT_SETTINGS.editor.showWorkspaceStats,
            showGitGraph:
                typeof editor.showGitGraph === "boolean"
                    ? editor.showGitGraph
                    : DEFAULT_SETTINGS.editor.showGitGraph,
            lineTraceEnabled:
                typeof editor.lineTraceEnabled === "boolean"
                    ? editor.lineTraceEnabled
                    : DEFAULT_SETTINGS.editor.lineTraceEnabled,
            rememberExpandedFolders:
                typeof editor.rememberExpandedFolders === "boolean"
                    ? editor.rememberExpandedFolders
                    : DEFAULT_SETTINGS.editor.rememberExpandedFolders,
        },
        terminal: {
            commandSuggestions:
                typeof terminal.commandSuggestions === "boolean"
                    ? terminal.commandSuggestions
                    : DEFAULT_SETTINGS.terminal.commandSuggestions,
            gpuAcceleration: isTerminalGpuAcceleration(terminal.gpuAcceleration)
                ? terminal.gpuAcceleration
                : DEFAULT_SETTINGS.terminal.gpuAcceleration,
        },
        ai: {
            enabled:
                typeof ai.enabled === "boolean"
                    ? ai.enabled
                    : DEFAULT_SETTINGS.ai.enabled,
            provider: isAiProviderId(ai.provider)
                ? ai.provider
                : DEFAULT_SETTINGS.ai.provider,
            model: aiModel,
            apiKeyEnv,
            includeWorkspaceContext:
                typeof ai.includeWorkspaceContext === "boolean"
                    ? ai.includeWorkspaceContext
                    : DEFAULT_SETTINGS.ai.includeWorkspaceContext,
            inlineCompletionsEnabled:
                typeof ai.inlineCompletionsEnabled === "boolean"
                    ? ai.inlineCompletionsEnabled
                    : DEFAULT_SETTINGS.ai.inlineCompletionsEnabled,
            commandPermissionMode: isAiCommandPermissionMode(
                ai.commandPermissionMode,
            )
                ? ai.commandPermissionMode
                : DEFAULT_SETTINGS.ai.commandPermissionMode,
        },
        planning: {
            enabled:
                typeof planning.enabled === "boolean"
                    ? planning.enabled
                    : DEFAULT_SETTINGS.planning.enabled,
            showInSidebar:
                typeof planning.showInSidebar === "boolean"
                    ? planning.showInSidebar
                    : DEFAULT_SETTINGS.planning.showInSidebar,
            sidebarSide: isEditorSidebarSide(planning.sidebarSide)
                ? planning.sidebarSide
                : DEFAULT_SETTINGS.planning.sidebarSide,
            agentAccess:
                typeof planning.agentAccess === "boolean"
                    ? planning.agentAccess
                    : DEFAULT_SETTINGS.planning.agentAccess,
            confirmAgentWrites:
                typeof planning.confirmAgentWrites === "boolean"
                    ? planning.confirmAgentWrites
                    : DEFAULT_SETTINGS.planning.confirmAgentWrites,
            rememberOpenDocument:
                typeof planning.rememberOpenDocument === "boolean"
                    ? planning.rememberOpenDocument
                    : DEFAULT_SETTINGS.planning.rememberOpenDocument,
        },
        lsp: {
            enabled:
                typeof lsp.enabled === "boolean"
                    ? lsp.enabled
                    : DEFAULT_SETTINGS.lsp.enabled,
            pythonVirtualEnvPath:
                typeof lsp.pythonVirtualEnvPath === "string"
                    ? lsp.pythonVirtualEnvPath.trim()
                    : DEFAULT_SETTINGS.lsp.pythonVirtualEnvPath,
            pythonInterpreterPath:
                typeof lsp.pythonInterpreterPath === "string"
                    ? lsp.pythonInterpreterPath.trim()
                    : DEFAULT_SETTINGS.lsp.pythonInterpreterPath,
        },
        customFonts: normalizeCustomFonts(root.customFonts),
        spotify: {
            clientId:
                typeof (isRecord(root.spotify) ? root.spotify.clientId : "") ===
                "string"
                    ? (
                          (isRecord(root.spotify)
                              ? root.spotify.clientId
                              : "") as string
                      ).trim()
                    : DEFAULT_SETTINGS.spotify.clientId,
        },
    };
}
