/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export const EXTENSION_IPC_CHANNELS = {
    list: "extensions:list",
    activate: "extensions:activate",
    setEnabled: "extensions:setEnabled",
    reload: "extensions:reload",
    marketplace: "extensions:marketplace",
    themeMarketplace: "extensions:themeMarketplace",
    install: "extensions:install",
    installTheme: "extensions:installTheme",
    uninstall: "extensions:uninstall",
    getReadme: "extensions:getReadme",
    getReadmeAssetUrls: "extensions:getReadmeAssetUrls",
    getAssetUrls: "extensions:getAssetUrls",
    openFolder: "extensions:openFolder",
    executeCommand: "extensions:executeCommand",
    openWindow: "extensions:openWindow",
    closeWindow: "extensions:closeWindow",
    getWorkspace: "extensions:getWorkspace",
    consumeIntent: "extensions:consumeIntent",
    stateChanged: "extensions:stateChanged",
    workspaceChanged: "extensions:workspace",
    intent: "extensions:intent",
    requestWebview: "extensions:requestWebview",
    openWebview: "extensions:openWebview",
    previewOpen: "extensions:previewOpen",
    previewOpenResult: "extensions:previewOpenResult",
} as const;

export type ExtensionIpcChannel =
    (typeof EXTENSION_IPC_CHANNELS)[keyof typeof EXTENSION_IPC_CHANNELS];

export const TABS_IPC_CHANNELS = {
    request: "tabs:request",
    result: "tabs:result",
} as const;

export type TabsIpcChannel =
    (typeof TABS_IPC_CHANNELS)[keyof typeof TABS_IPC_CHANNELS];

export const TERMINAL_API_IPC_CHANNELS = {
    request: "terminal-api:request",
    result: "terminal-api:result",
    event: "terminal-api:event",
} as const;

export type TerminalApiIpcChannel =
    (typeof TERMINAL_API_IPC_CHANNELS)[keyof typeof TERMINAL_API_IPC_CHANNELS];

export const AGENT_API_IPC_CHANNELS = {
    request: "agent-api:request",
    result: "agent-api:result",
    event: "agent-api:event",
} as const;

export type AgentApiIpcChannel =
    (typeof AGENT_API_IPC_CHANNELS)[keyof typeof AGENT_API_IPC_CHANNELS];

export const WORKSPACE_API_IPC_CHANNELS = {
    request: "workspace-api:request",
    result: "workspace-api:result",
    event: "workspace-api:event",
} as const;

export type WorkspaceApiIpcChannel =
    (typeof WORKSPACE_API_IPC_CHANNELS)[keyof typeof WORKSPACE_API_IPC_CHANNELS];

export const GIT_API_IPC_CHANNELS = {
    request: "git-api:request",
    result: "git-api:result",
} as const;

export type GitApiIpcChannel =
    (typeof GIT_API_IPC_CHANNELS)[keyof typeof GIT_API_IPC_CHANNELS];

export const SETTINGS_API_IPC_CHANNELS = {
    request: "settings-api:request",
    result: "settings-api:result",
    event: "settings-api:event",
} as const;

export type SettingsApiIpcChannel =
    (typeof SETTINGS_API_IPC_CHANNELS)[keyof typeof SETTINGS_API_IPC_CHANNELS];

export const TASKS_API_IPC_CHANNELS = {
    request: "tasks-api:request",
    result: "tasks-api:result",
    event: "tasks-api:event",
} as const;

export type TasksApiIpcChannel =
    (typeof TASKS_API_IPC_CHANNELS)[keyof typeof TASKS_API_IPC_CHANNELS];

export const TESTING_API_IPC_CHANNELS = {
    request: "testing-api:request",
    result: "testing-api:result",
    event: "testing-api:event",
} as const;

export type TestingApiIpcChannel =
    (typeof TESTING_API_IPC_CHANNELS)[keyof typeof TESTING_API_IPC_CHANNELS];

export const DEBUG_API_IPC_CHANNELS = {
    request: "debug-api:request",
    result: "debug-api:result",
    event: "debug-api:event",
} as const;

export type DebugApiIpcChannel =
    (typeof DEBUG_API_IPC_CHANNELS)[keyof typeof DEBUG_API_IPC_CHANNELS];

export const LANGUAGES_API_IPC_CHANNELS = {
    request: "languages-api:request",
    result: "languages-api:result",
    event: "languages-api:event",
} as const;

export type LanguagesApiIpcChannel =
    (typeof LANGUAGES_API_IPC_CHANNELS)[keyof typeof LANGUAGES_API_IPC_CHANNELS];

export const WEBVIEW_API_IPC_CHANNELS = {
    request: "webview-api:request",
    result: "webview-api:result",
} as const;

export type WebviewApiIpcChannel =
    (typeof WEBVIEW_API_IPC_CHANNELS)[keyof typeof WEBVIEW_API_IPC_CHANNELS];

export const OUTPUT_API_IPC_CHANNELS = {
    request: "output-api:request",
    result: "output-api:result",
} as const;

export type OutputApiIpcChannel =
    (typeof OUTPUT_API_IPC_CHANNELS)[keyof typeof OUTPUT_API_IPC_CHANNELS];

export const TOAST_API_IPC_CHANNELS = {
    request: "toast-api:request",
    result: "toast-api:result",
    openMarkdown: "toast-api:openMarkdown",
} as const;

export type ToastApiIpcChannel =
    (typeof TOAST_API_IPC_CHANNELS)[keyof typeof TOAST_API_IPC_CHANNELS];
