/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Settings API contract. Extensions read and update nested Axon settings with
// dotted keys or nested patches; Axon owns validation, persistence, live preview
// broadcasts, and the concrete Settings window or tab surface. This package is
// separate from the extension lifecycle contract so settings ownership stays
// with its own API.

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

export const AI_PROVIDER_IDS = ["local"] as const;
export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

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

export const AI_COMMAND_PERMISSION_MODES = [
    "ask",
    "allowlist",
    "auto",
] as const;
export type AiCommandPermissionMode =
    (typeof AI_COMMAND_PERMISSION_MODES)[number];

export type EditorSidebarSide = "left" | "right";
export type EditorSettingsSurface = "tab" | "window";
export const ZEN_WORKSPACE_TREE_SURFACES = ["modal", "sidebar"] as const;
export type ZenWorkspaceTreeSurface =
    (typeof ZEN_WORKSPACE_TREE_SURFACES)[number];

export interface CustomFont {
    family: string;
    url: string;
    path: string;
    weight?: number;
    style?: "normal" | "italic";
    stretch?: string;
}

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

export interface TerminalSettings {
    commandSuggestions: boolean;
    gpuAcceleration: TerminalGpuAcceleration;
}

export interface AiSettings {
    enabled: boolean;
    provider: AiProviderId;
    model: string;
    apiKeyEnv: string;
    includeWorkspaceContext: boolean;
    inlineCompletionsEnabled: boolean;
    commandPermissionMode: AiCommandPermissionMode;
}

export interface PlanningSettings {
    enabled: boolean;
    showInSidebar: boolean;
    sidebarSide: EditorSidebarSide;
    agentAccess: boolean;
    confirmAgentWrites: boolean;
    rememberOpenDocument: boolean;
}

export interface LspSettings {
    enabled: boolean;
    pythonVirtualEnvPath: string;
    pythonInterpreterPath: string;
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

type DeepPartial<T> = T extends (infer _Item)[]
    ? T
    : T extends object
      ? { [Key in keyof T]?: DeepPartial<T[Key]> }
      : T;

export type SettingsPatch = DeepPartial<AxonSettings>;

export interface SettingsDisposable {
    dispose(): void;
}

export interface SettingsRootRequest {
    rootPath?: string | null;
}

export interface SettingsGetRequest extends SettingsRootRequest {
    key?: string;
}

export interface SettingsGetDefaultsRequest {
    key?: string;
}

export interface SettingsGetResult {
    ok: boolean;
    message: string;
    settings?: AxonSettings;
    value?: unknown;
}

export interface SettingsDefaultsResult {
    ok: boolean;
    message: string;
    defaults?: AxonSettings;
    value?: unknown;
}

export interface SettingsSetRequest extends SettingsRootRequest {
    key: string;
    value: unknown;
}

export interface SettingsUpdateRequest extends SettingsRootRequest {
    patch: SettingsPatch;
}

export interface SettingsUpdateResult {
    ok: boolean;
    message: string;
    settings?: AxonSettings;
}

export interface SettingsResetRequest extends SettingsRootRequest {
    key?: string;
    keys?: string[];
}

export interface SettingsPreviewRequest extends SettingsRootRequest {
    patch: SettingsPatch;
}

export interface SettingsActionResult {
    ok: boolean;
    message: string;
}

export interface SettingsChangeEvent {
    rootPath: string | null;
    settings: AxonSettings;
    changedKeys: string[];
}

export interface SettingsRegistry {
    get(request?: SettingsGetRequest): Promise<SettingsGetResult>;
    getDefaults(
        request?: SettingsGetDefaultsRequest,
    ): Promise<SettingsDefaultsResult>;
    set(request: SettingsSetRequest): Promise<SettingsUpdateResult>;
    update(request: SettingsUpdateRequest): Promise<SettingsUpdateResult>;
    reset(request: SettingsResetRequest): Promise<SettingsUpdateResult>;
    preview(request: SettingsPreviewRequest): Promise<SettingsUpdateResult>;
    clearPreview(): Promise<SettingsUpdateResult>;
    onDidChange(
        listener: (settings: AxonSettings, changedKeys: string[]) => void,
    ): SettingsDisposable;
    open(): Promise<SettingsActionResult>;
}
