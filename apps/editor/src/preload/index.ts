/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Exposes a controlled renderer API through contextBridge; file events are
// pushed from the main process instead of being polled by the renderer.
import { contextBridge, ipcRenderer, webUtils } from "electron";
import { type AppGlassMode, type AxonSettings, type CustomFont } from "../shared/core/settings";
import { type AxonCommand } from "../shared/commands/commands";
import {
  type TerminalSurfaceDockMode,
  type TerminalWindowHandoff,
} from "../shared/terminal/terminalWindow";
import {
  type AgentResumeRequest,
  type CliToolInstallResult,
  type CliToolStatus,
  type CoreRequest,
  type CoreResponse,
  type OpenWorkspaceFolder,
} from "../shared/core/app";
import {
  type AiChatRequest,
  type AiChatResult,
  type AiChatStreamEvent,
  type AiChatStreamStarted,
  type AiInlineCompletionRequest,
  type AiInlineCompletionResult,
  type AiModelInfo,
  type AiProjectContext,
  type AiPullEvent,
  type AiPullStarted,
  type AiRuntimeStatus,
  type AiUiToolResult,
} from "../shared/ai/ai";
import {
  type AgentConversationRecord,
  type AgentConversationSnapshot,
} from "../shared/ai/agentConversations";
import { type EditorDiagnostic } from "../shared/editor/language/diagnostics/diagnostics";
import {
  type PlanningDocument,
  type SavePlanningDocumentInput,
} from "../shared/planning/planning";
import { type FolderChangeEvent } from "../shared/workspace/fs";
import {
  type GitActionResult,
  type GitBranchAction,
  type GitBranchListResult,
  type GitBlameResult,
  type GitCloneResult,
  type GitCloneProgressEvent,
  type GitConflictListResult,
  type GitConflictResolution,
  type GitCommitResult,
  type GitCommitDiffResult,
  type GitDiffResult,
  type GitGraphResult,
  type GitHistoryCommit,
  type GitHistoryResult,
  type GitStashAction,
  type GitStashListResult,
  type GitStatusResult,
  type GitWorktreeAction,
  type GitWorktreeListResult,
} from "../shared/workspace/git";
import {
  type TaskFinishedEvent,
  type TaskOutputEvent,
  type TaskRunResult,
  type WorkspaceTask,
} from "../shared/extensions/tasks";
import {
  type TestDiscoveryResult,
  type TestFinishedEvent,
  type TestOutputEvent,
  type TestRunResult,
  type TestStopResult,
} from "../shared/editor/testing/tests";
import {
  type LanguageServerCodeActionRequest,
  type LanguageServerCodeActionResult,
  type LanguageServerCompletionRequest,
  type LanguageServerCompletionResolveRequest,
  type LanguageServerCompletionResult,
  type LanguageServerDefinitionRequest,
  type LanguageServerDefinitionResult,
  type LanguageServerDocumentSyncRequest,
  type LanguageServerExecuteCommandRequest,
  type LanguageServerExecuteCommandResult,
  type LanguageServerFormatRequest,
  type LanguageServerFormatResult,
  type LanguageServerHoverRequest,
  type LanguageServerHoverResult,
  type LanguageServerLifecycleResult,
  type LanguageServerReferencesRequest,
  type LanguageServerReferencesResult,
  type LanguageServerRenameRequest,
  type LanguageServerRenameResult,
  type LanguageServerSemanticTokensRequest,
  type LanguageServerSemanticTokensResult,
  type LanguageServerSignatureHelpRequest,
  type LanguageServerSignatureHelpResult,
  type LanguageServerStartForFileRequest,
  type LanguageServerStatus,
  type PythonWorkspaceEnvironmentStatus,
} from "../shared/editor/language/lsp/lsp";
import {
  type ManagedLanguageToolId,
  type ManagedLanguageToolInstallResult,
  type ManagedLanguageToolProgress,
  type ManagedLanguageToolStatus,
} from "../shared/editor/language/tools/languageTools";
import {
  type DebuggerAdapterId,
  type DebuggerAdapterInstallResult,
  type DebuggerAdapterStatus,
} from "../shared/editor/debugging/debugger";
import type {
  DapClientEvent,
  DapLaunchRequest,
  DapSessionSnapshot,
} from "../shared/editor/debugging/dap";
import {
  type UpdateActionResult,
  type UpdateInfo,
  type UpdateInstallState,
} from "../shared/core/updates";
import {
  type HtmlPreviewActionResult,
  type HtmlPreviewConsoleEvent,
} from "../shared/extensions/htmlPreview";
import { type ExtensionWebviewActionResult } from "../shared/extensions/extensionWebview";
import { type WorkspaceIndexSummary } from "../shared/workspace/workspaceIndex";
import {
  type ExtensionActionResult,
  type ExtensionCommandExecutionResult,
  type ExtensionMarketplaceState,
  type ExtensionReadmeResult,
  type ExtensionReadmeAssetUrlsResult,
  type ExtensionState,
} from "../shared/extensions/extensions";
import type {
  SpotifyActionResult,
  SpotifyAuthResult,
  SpotifyDevicesResult,
  SpotifyPlaybackResult,
  SpotifyPlaylistsResult,
  SpotifyPlayTrackRequest,
  SpotifyStatusResult,
  SpotifyTracksResult,
} from "../shared/extensions/spotify";

const subscribeCliOpenPath = (channel: "cli:open-folder" | "cli:open-file", callback: (path: string) => void) => {
  const listener = (_: unknown, path: string) => callback(path);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

const EXTENSION_IPC_CHANNELS = {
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
  openFolder: "extensions:openFolder",
  executeCommand: "extensions:executeCommand",
} as const;

contextBridge.exposeInMainWorld("axon", {
  platform: process.platform,
  isWindowFullScreen: (): Promise<boolean> =>
    ipcRenderer.invoke("window:isFullScreen"),
  setWindowButtonVisibility: (visible: boolean): Promise<void> =>
    ipcRenderer.invoke("window:setWindowButtonVisibility", visible),
  onWindowFullScreenChanged: (callback: (isFullScreen: boolean) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      isFullScreen: boolean,
    ) => callback(isFullScreen);
    ipcRenderer.on("window:fullScreenChanged", listener);
    return () =>
      ipcRenderer.removeListener("window:fullScreenChanged", listener);
  },
  coreRequest: (request: CoreRequest): Promise<CoreResponse> =>
    ipcRenderer.invoke("core:request", request),
  cancelCoreRequest: (requestId: string): Promise<boolean> =>
    ipcRenderer.invoke("core:cancelRequest", requestId),
  createTerminalTicket: (workingDirectory: string | null): Promise<string> =>
    ipcRenderer.invoke("core:createTerminalTicket", workingDirectory),
  getTerminalCommandHistory: (): Promise<string[]> =>
    ipcRenderer.invoke("terminal:getCommandHistory"),
  openTerminalWindow: (handoff: TerminalWindowHandoff): Promise<void> =>
    ipcRenderer.invoke("terminal:openWindow", handoff),
  closeTerminalWindow: (
    dockMode: TerminalSurfaceDockMode,
  ): Promise<void> => ipcRenderer.invoke("terminal:closeWindow", dockMode),
  onTerminalDocked: (
    callback: (handoff: TerminalWindowHandoff | null) => void,
  ) => {
    const handler = (_: unknown, handoff: TerminalWindowHandoff | null) =>
      callback(handoff);
    ipcRenderer.on("terminal:docked", handler);
    return () => ipcRenderer.removeListener("terminal:docked", handler);
  },
  getLocalAssetUrl: (filePath: string): Promise<string> =>
    ipcRenderer.invoke("assets:getLocalUrl", filePath),
  openLocalAsset: (filePath: string): Promise<void> =>
    ipcRenderer.invoke("assets:openLocalFile", filePath),
  openFolder: () => ipcRenderer.invoke("dialog:openFolder"),
  authorizeWorkspaceRoot: (rootPath: string): Promise<string> =>
    ipcRenderer.invoke("workspace:authorizeKnownRoot", rootPath),
  authorizeDroppedWorkspace: (files: File[]): Promise<string> => {
    const filePaths = files
      .map((file) => webUtils.getPathForFile(file))
      .filter((path) => path.length > 0);
    return ipcRenderer.invoke("workspace:authorizeDroppedWorkspace", filePaths);
  },
  authorizeDroppedFiles: (
    files: File[],
    rootPath?: string | null,
  ): Promise<string[]> => {
    const filePaths = files
      .map((file) => webUtils.getPathForFile(file))
      .filter((path) => path.length > 0);
    return ipcRenderer.invoke(
      "workspace:authorizeDroppedFiles",
      filePaths,
      rootPath,
    );
  },
  readTextFile: (
    filePath: string,
    rootPath: string,
  ): Promise<{
    path: string;
    content: string | null;
    readOnly: boolean;
    external: boolean;
  }> => ipcRenderer.invoke("workspace:readTextFile", filePath, rootPath),
  writeTextFile: (
    filePath: string,
    content: string,
    rootPath: string,
  ): Promise<void> =>
    ipcRenderer.invoke("workspace:writeTextFile", filePath, content, rootPath),
  saveFileAs: (
    suggestedPath: string,
    content: string,
  ): Promise<string | null> =>
    ipcRenderer.invoke("dialog:saveFileAs", suggestedPath, content),
  saveMarkdownPdf: (
    suggestedName: string,
    documentHtml: string,
  ): Promise<string | null> =>
    ipcRenderer.invoke("dialog:saveMarkdownPdf", suggestedName, documentHtml),
  getCliToolStatus: (): Promise<CliToolStatus> =>
    ipcRenderer.invoke("app:getCliToolStatus"),
  installCliTool: (): Promise<CliToolInstallResult> =>
    ipcRenderer.invoke("app:installCliTool"),
  updateOpenWorkspaceFolders: (
    folderPaths: string[],
  ): Promise<OpenWorkspaceFolder[]> =>
    ipcRenderer.invoke("app:updateOpenWorkspaceFolders", folderPaths),
  listOpenWorkspaceFolders: (): Promise<OpenWorkspaceFolder[]> =>
    ipcRenderer.invoke("app:listOpenWorkspaceFolders"),
  focusOpenWorkspaceWindow: (rendererId: number): Promise<boolean> =>
    ipcRenderer.invoke("app:focusOpenWorkspaceWindow", rendererId),
  onOpenWorkspaceFoldersChanged: (
    callback: (folders: OpenWorkspaceFolder[]) => void,
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      folders: OpenWorkspaceFolder[],
    ) => callback(folders);

    ipcRenderer.on("app:openWorkspaceFoldersChanged", listener);
    return () =>
      ipcRenderer.removeListener("app:openWorkspaceFoldersChanged", listener);
  },
  getAgentResumeRequest: (): Promise<AgentResumeRequest | null> =>
    ipcRenderer.invoke("app:getAgentResumeRequest"),
  saveAgentResumeRequest: (request: AgentResumeRequest): Promise<boolean> =>
    ipcRenderer.invoke("app:saveAgentResumeRequest", request),
  onAgentResumeRequest: (callback: (request: AgentResumeRequest) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      request: AgentResumeRequest,
    ) => callback(request);

    ipcRenderer.on("agent:resumeRequest", listener);
    return () => ipcRenderer.removeListener("agent:resumeRequest", listener);
  },
  loadAgentConversations: (
    folderPath: string | null,
  ): Promise<AgentConversationSnapshot | null> =>
    ipcRenderer.invoke("agentConversations:load", folderPath),
  saveAgentConversations: (
    folderPath: string | null,
    state: AgentConversationSnapshot,
  ): Promise<void> =>
    ipcRenderer.invoke("agentConversations:save", folderPath, state),
  saveAgentConversation: (
    folderPath: string | null,
    conversation: AgentConversationRecord,
    activeId: string,
  ): Promise<void> =>
    ipcRenderer.invoke(
      "agentConversations:saveConversation",
      folderPath,
      conversation,
      activeId,
    ),
  onCliOpenFolder: (callback: (folderPath: string) => void) => subscribeCliOpenPath("cli:open-folder", callback),
  onCliOpenFile: (callback: (filePath: string) => void) => subscribeCliOpenPath("cli:open-file", callback),
  consumeCliOpenFolder: () => ipcRenderer.invoke("app:consumeCliOpenFolder"),
  consumeCliOpenFile: () => ipcRenderer.invoke("app:consumeCliOpenFile"),
  importFont: (): Promise<CustomFont | null> =>
    ipcRenderer.invoke("dialog:importFont"),
  listAvailableFonts: (): Promise<CustomFont[]> =>
    ipcRenderer.invoke("fonts:listAvailable"),
  selectEditorBackgroundImage: (): Promise<string | null> =>
    ipcRenderer.invoke("dialog:selectEditorBackgroundImage"),
  selectPythonVirtualEnv: (
    folderPath?: string | null,
  ): Promise<{
    virtualEnvPath: string;
    interpreterPath: string;
  } | null> => ipcRenderer.invoke("dialog:selectPythonVirtualEnv", folderPath),
  getSettings: (folderPath?: string | null) =>
    ipcRenderer.invoke("settings:get", folderPath),
  getPythonWorkspaceEnvironment: (
    folderPath?: string | null,
    activeLanguageId?: string,
  ): Promise<PythonWorkspaceEnvironmentStatus> =>
    ipcRenderer.invoke(
      "settings:getPythonEnvironment",
      folderPath,
      activeLanguageId,
    ),
  updateSettings: (settings: AxonSettings, folderPath?: string | null) =>
    ipcRenderer.invoke("settings:update", settings, folderPath),
  setWindowGlass: (
    mode: AppGlassMode,
    opaqueBackground: string,
    appearance: "light" | "dark",
  ): Promise<void> =>
    ipcRenderer.invoke("window:setGlass", mode, opaqueBackground, appearance),
  refreshWindowGlass: (): Promise<void> =>
    ipcRenderer.invoke("window:refreshGlass"),
  ensureSettingsFile: (folderPath?: string | null, settings?: AxonSettings) =>
    ipcRenderer.invoke("settings:ensureFile", folderPath, settings),
  openSettingsWindow: (folderPath?: string | null): Promise<void> =>
    ipcRenderer.invoke("settings:openWindow", folderPath),
  closeSettingsWindow: (): Promise<void> =>
    ipcRenderer.invoke("settings:closeWindow"),
  onSettingsPreview: (callback: (settings: AxonSettings) => void) => {
    const handler = (_: unknown, settings: AxonSettings) => callback(settings);
    ipcRenderer.on("settings:preview", handler);
    return () => ipcRenderer.removeListener("settings:preview", handler);
  },
  onSettingsChanged: (callback: (settings: AxonSettings) => void) => {
    const handler = (_: unknown, settings: AxonSettings) => callback(settings);
    ipcRenderer.on("settings:changed", handler);
    return () => ipcRenderer.removeListener("settings:changed", handler);
  },
  onSettingsAction: (
    callback: (action: "openLanguageTools" | "viewLogs") => void,
  ) => {
    const handler = (
      _: unknown,
      action: "openLanguageTools" | "viewLogs",
    ) => callback(action);
    ipcRenderer.on("settings:action", handler);
    return () => ipcRenderer.removeListener("settings:action", handler);
  },
  getProjectDiagnostics: (folderPath: string): Promise<EditorDiagnostic[]> =>
    ipcRenderer.invoke("diagnostics:project", folderPath),
  exportAgentDiagnostics: (snapshot: {
    workspace: string;
    updatedAt: string;
    diagnostics: EditorDiagnostic[];
  }): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke("diagnostics:exportAgent", snapshot),
  listPlanningDocuments: (folderPath: string): Promise<PlanningDocument[]> =>
    ipcRenderer.invoke("planning:list", folderPath),
  savePlanningDocument: (
    folderPath: string,
    input: SavePlanningDocumentInput,
  ): Promise<PlanningDocument> =>
    ipcRenderer.invoke("planning:save", folderPath, input),
  deletePlanningDocument: (folderPath: string, id: string): Promise<boolean> =>
    ipcRenderer.invoke("planning:delete", folderPath, id),
  createLocalHistorySnapshot: (folderPath: string, filePath: string, content: string) => ipcRenderer.invoke("localHistory:create", folderPath, filePath, content),
  listLocalHistory: (folderPath: string, filePath: string) => ipcRenderer.invoke("localHistory:list", folderPath, filePath),
  getLocalHistorySnapshot: (folderPath: string, filePath: string, id: string) => ipcRenderer.invoke("localHistory:get", folderPath, filePath, id),
  listAiModels: (folderPath?: string | null): Promise<AiModelInfo[]> =>
    ipcRenderer.invoke("ai:listModels", folderPath),
  getAiProjectContext: (folderPath: string): Promise<AiProjectContext> =>
    ipcRenderer.invoke("ai:getProjectContext", folderPath),
  getAiRuntimeStatus: (folderPath?: string | null): Promise<AiRuntimeStatus> =>
    ipcRenderer.invoke("ai:getRuntimeStatus", folderPath),
  reconnectOpenCode: (folderPath?: string | null): Promise<boolean> =>
    ipcRenderer.invoke("ai:reconnectOpenCode", folderPath),
  runAiChat: (request: AiChatRequest): Promise<AiChatResult> =>
    ipcRenderer.invoke("ai:chat", request),
  runAiChatStream: (request: AiChatRequest): Promise<AiChatStreamStarted> =>
    ipcRenderer.invoke("ai:chatStream", request),
  getInlineAiCompletion: (
    request: AiInlineCompletionRequest,
  ): Promise<AiInlineCompletionResult> =>
    ipcRenderer.invoke("ai:inlineCompletion", request),
  cancelAiChatStream: (requestId: string): Promise<boolean> =>
    ipcRenderer.invoke("ai:cancelChatStream", requestId),
  reportAiUiToolResult: (result: AiUiToolResult): Promise<boolean> =>
    ipcRenderer.invoke("ai:uiToolResult", result),
  pullAiModel: (model: string): Promise<AiPullStarted> =>
    ipcRenderer.invoke("ai:pullModel", model),
  cancelAiModelPull: (requestId: string): Promise<boolean> =>
    ipcRenderer.invoke("ai:cancelPullModel", requestId),
  getLanguageServerStatus: (
    folderPath: string,
  ): Promise<LanguageServerStatus[]> =>
    ipcRenderer.invoke("lsp:status", folderPath),
  getWorkspaceLanguageServerStatus: (
    folderPath: string,
    languageId: string,
  ): Promise<LanguageServerStatus[]> =>
    ipcRenderer.invoke("lsp:workspaceStatus", folderPath, languageId),
  startLanguageServers: (
    folderPath: string,
  ): Promise<LanguageServerLifecycleResult> =>
    ipcRenderer.invoke("lsp:start", folderPath),
  startLanguageServerForLanguage: (
    request: LanguageServerStartForFileRequest,
  ): Promise<LanguageServerLifecycleResult> =>
    ipcRenderer.invoke("lsp:startForLanguage", request),
  getManagedLanguageToolRecommendation: (
    languageId: string,
  ): Promise<ManagedLanguageToolStatus | null> =>
    ipcRenderer.invoke("languageTools:recommendation", languageId),
  getManagedLanguageToolStatusForLanguage: (
    languageId: string,
  ): Promise<ManagedLanguageToolStatus | null> =>
    ipcRenderer.invoke("languageTools:statusForLanguage", languageId),
  getManagedLanguageToolStatus: (
    id: ManagedLanguageToolId,
  ): Promise<ManagedLanguageToolStatus> =>
    ipcRenderer.invoke("languageTools:status", id),
  listManagedLanguageTools: (): Promise<ManagedLanguageToolStatus[]> =>
    ipcRenderer.invoke("languageTools:list"),
  getManagedLanguageToolInstallProgress: (
    id: ManagedLanguageToolId,
  ): Promise<ManagedLanguageToolProgress | null> =>
    ipcRenderer.invoke("languageTools:installProgress", id),
  listManagedLanguageToolInstallProgress: (): Promise<
    ManagedLanguageToolProgress[]
  > => ipcRenderer.invoke("languageTools:listInstallProgress"),
  installManagedLanguageTool: (
    id: ManagedLanguageToolId,
  ): Promise<ManagedLanguageToolInstallResult> =>
    ipcRenderer.invoke("languageTools:install", id),
  cancelManagedLanguageToolInstall: (
    id: ManagedLanguageToolId,
  ): Promise<boolean> => ipcRenderer.invoke("languageTools:cancel", id),
  uninstallManagedLanguageTool: (
    id: ManagedLanguageToolId,
  ): Promise<ManagedLanguageToolInstallResult> =>
    ipcRenderer.invoke("languageTools:uninstall", id),
  listDebuggerAdapters: (): Promise<DebuggerAdapterStatus[]> =>
    ipcRenderer.invoke("debugger:listAdapters"),
  installDebuggerAdapter: (
    id: DebuggerAdapterId,
  ): Promise<DebuggerAdapterInstallResult> =>
    ipcRenderer.invoke("debugger:installAdapter", id),
  startDebuggerSession: (
    request: DapLaunchRequest,
  ): Promise<DapSessionSnapshot> => ipcRenderer.invoke("debugger:start", request),
  requestDebugger: (
    sessionId: string,
    command: string,
    argumentsValue?: Record<string, unknown>,
  ) => ipcRenderer.invoke("debugger:request", sessionId, command, argumentsValue),
  selectDebuggerFrame: (sessionId: string, frameId: number): Promise<DapSessionSnapshot> =>
    ipcRenderer.invoke("debugger:selectFrame", sessionId, frameId),
  stopDebuggerSession: (sessionId: string): Promise<boolean> =>
    ipcRenderer.invoke("debugger:stop", sessionId),
  getDebuggerSnapshot: (
    sessionId: string,
  ): Promise<DapSessionSnapshot | null> =>
    ipcRenderer.invoke("debugger:snapshot", sessionId),
  stopLanguageServers: (
    folderPath: string,
  ): Promise<LanguageServerLifecycleResult> =>
    ipcRenderer.invoke("lsp:stop", folderPath),
  getLanguageServerCompletions: (
    request: LanguageServerCompletionRequest,
  ): Promise<LanguageServerCompletionResult> =>
    ipcRenderer.invoke("lsp:completion", request),
  resolveLanguageServerCompletion: (
    request: LanguageServerCompletionResolveRequest,
  ): Promise<LanguageServerCompletionResult> =>
    ipcRenderer.invoke("lsp:resolveCompletion", request),
  syncLanguageServerDocument: (
    request: LanguageServerDocumentSyncRequest,
  ): Promise<void> => ipcRenderer.invoke("lsp:syncDocument", request),
  getLanguageServerHover: (
    request: LanguageServerHoverRequest,
  ): Promise<LanguageServerHoverResult> =>
    ipcRenderer.invoke("lsp:hover", request),
  getLanguageServerDefinitions: (
    request: LanguageServerDefinitionRequest,
  ): Promise<LanguageServerDefinitionResult> =>
    ipcRenderer.invoke("lsp:definition", request),
  getLanguageServerReferences: (
    request: LanguageServerReferencesRequest,
  ): Promise<LanguageServerReferencesResult> =>
    ipcRenderer.invoke("lsp:references", request),
  renameLanguageServerSymbol: (
    request: LanguageServerRenameRequest,
  ): Promise<LanguageServerRenameResult> =>
    ipcRenderer.invoke("lsp:rename", request),
  formatLanguageServerDocument: (
    request: LanguageServerFormatRequest,
  ): Promise<LanguageServerFormatResult> =>
    ipcRenderer.invoke("lsp:format", request),
  getLanguageServerSignatureHelp: (
    request: LanguageServerSignatureHelpRequest,
  ): Promise<LanguageServerSignatureHelpResult> =>
    ipcRenderer.invoke("lsp:signatureHelp", request),
  getLanguageServerSemanticTokens: (
    request: LanguageServerSemanticTokensRequest,
  ): Promise<LanguageServerSemanticTokensResult> =>
    ipcRenderer.invoke("lsp:semanticTokens", request),
  getLanguageServerCodeActions: (
    request: LanguageServerCodeActionRequest,
  ): Promise<LanguageServerCodeActionResult> =>
    ipcRenderer.invoke("lsp:codeActions", request),
  executeLanguageServerCommand: (
    request: LanguageServerExecuteCommandRequest,
  ): Promise<LanguageServerExecuteCommandResult> =>
    ipcRenderer.invoke("lsp:executeCommand", request),
  onLanguageServerDiagnostics: (
    callback: (event: {
      folderPath: string;
      filePath: string;
      serverId: string;
      diagnostics: EditorDiagnostic[];
    }) => void,
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: {
        folderPath: string;
        filePath: string;
        serverId: string;
        diagnostics: EditorDiagnostic[];
      },
    ) => callback(payload);
    ipcRenderer.on("lsp:diagnostics", listener);
    return () => ipcRenderer.removeListener("lsp:diagnostics", listener);
  },
  onLanguageServerLog: (
    callback: (event: {
      folderPath: string;
      serverId: string;
      level: "info" | "error";
      message: string;
    }) => void,
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: {
        folderPath: string;
        serverId: string;
        level: "info" | "error";
        message: string;
      },
    ) => callback(payload);
    ipcRenderer.on("lsp:log", listener);
    return () => ipcRenderer.removeListener("lsp:log", listener);
  },
  getGitStatus: (folderPath: string): Promise<GitStatusResult> =>
    ipcRenderer.invoke("git:status", folderPath),
  cloneGitRepository: (
    repositoryUrl: string,
    requestId: string,
  ): Promise<GitCloneResult> =>
    ipcRenderer.invoke("git:clone", repositoryUrl, requestId),
  onGitCloneProgress: (callback: (event: GitCloneProgressEvent) => void) => {
    const handler = (_: unknown, event: GitCloneProgressEvent) =>
      callback(event);
    ipcRenderer.on("git:cloneProgress", handler);
    return () => ipcRenderer.removeListener("git:cloneProgress", handler);
  },
  listWorkspaceTasks: (folderPath: string): Promise<WorkspaceTask[]> =>
    ipcRenderer.invoke("tasks:list", folderPath),
  runWorkspaceTask: (
    folderPath: string,
    taskId: string,
  ): Promise<TaskRunResult> =>
    ipcRenderer.invoke("tasks:run", folderPath, taskId),
  discoverTests: (folderPath: string): Promise<TestDiscoveryResult> =>
    ipcRenderer.invoke("tests:discover", folderPath),
  runTests: (
    folderPath: string,
    providerId: string,
    targetId?: string | null,
  ): Promise<TestRunResult> =>
    ipcRenderer.invoke("tests:run", folderPath, providerId, targetId),
  stopTests: (): Promise<TestStopResult> => ipcRenderer.invoke("tests:stopAll"),
  getGitDiff: (
    folderPath: string,
    filePath: string,
    staged?: boolean,
    untracked?: boolean,
  ): Promise<GitDiffResult> =>
    ipcRenderer.invoke("git:diff", folderPath, filePath, staged, untracked),
  getGitFileBase: (folderPath: string, filePath: string): Promise<string> =>
    ipcRenderer.invoke("git:baseFile", folderPath, filePath),
  getGitBlame: (
    folderPath: string,
    filePath: string,
  ): Promise<GitBlameResult> =>
    ipcRenderer.invoke("git:blame", folderPath, filePath),
  getGitHistory: (
    folderPath: string,
    filePath?: string | null,
  ): Promise<GitHistoryResult> =>
    ipcRenderer.invoke("git:history", folderPath, filePath),
  getGitCommitDetail: (
    folderPath: string,
    hash: string,
  ): Promise<GitHistoryCommit | null> =>
    ipcRenderer.invoke("git:commitDetail", folderPath, hash),
  getGitCommitDiff: (
    folderPath: string,
    hash: string,
    filePath?: string | null,
    oldPath?: string | null,
  ): Promise<GitCommitDiffResult> =>
    ipcRenderer.invoke("git:commitDiff", folderPath, hash, filePath, oldPath),
  runGitAction: (
    folderPath: string,
    filePath: string,
    action: "stage" | "unstage" | "discard",
  ): Promise<GitActionResult> =>
    ipcRenderer.invoke("git:action", folderPath, filePath, action),
  commitGitChanges: (
    folderPath: string,
    message: string,
  ): Promise<GitCommitResult> =>
    ipcRenderer.invoke("git:commit", folderPath, message),
  listGitBranches: (folderPath: string): Promise<GitBranchListResult> =>
    ipcRenderer.invoke("git:branches", folderPath),
  runGitBranchAction: (
    folderPath: string,
    action: GitBranchAction,
  ): Promise<GitActionResult> =>
    ipcRenderer.invoke("git:branchAction", folderPath, action),
  listGitStashes: (folderPath: string): Promise<GitStashListResult> =>
    ipcRenderer.invoke("git:stashes", folderPath),
  runGitStashAction: (
    folderPath: string,
    action: GitStashAction,
  ): Promise<GitActionResult> =>
    ipcRenderer.invoke("git:stashAction", folderPath, action),
  listGitConflicts: (folderPath: string): Promise<GitConflictListResult> =>
    ipcRenderer.invoke("git:conflicts", folderPath),
  resolveGitConflict: (
    folderPath: string,
    resolution: GitConflictResolution,
  ): Promise<GitActionResult> =>
    ipcRenderer.invoke("git:resolveConflict", folderPath, resolution),
  listGitWorktrees: (folderPath: string): Promise<GitWorktreeListResult> =>
    ipcRenderer.invoke("git:worktrees", folderPath),
  selectGitWorktreePath: (folderPath: string): Promise<string | null> =>
    ipcRenderer.invoke("git:selectWorktreePath", folderPath),
  runGitWorktreeAction: (
    folderPath: string,
    action: GitWorktreeAction,
  ): Promise<GitActionResult> =>
    ipcRenderer.invoke("git:worktreeAction", folderPath, action),
  getGitGraph: (folderPath: string): Promise<GitGraphResult> =>
    ipcRenderer.invoke("git:graph", folderPath),
  getAppInfo: () => ipcRenderer.invoke("app:getInfo"),
  listExtensions: (folderPath?: string | null): Promise<ExtensionState> =>
    ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.list, folderPath),
  activateExtensionEvent: (
    activationEvent: string,
    folderPath?: string | null,
  ): Promise<ExtensionActionResult> =>
    ipcRenderer.invoke(
      EXTENSION_IPC_CHANNELS.activate,
      activationEvent,
      folderPath,
    ),
  executeExtensionCommand: (
    commandId: string,
    args?: unknown[],
    folderPath?: string | null,
  ): Promise<ExtensionCommandExecutionResult> =>
    ipcRenderer.invoke(
      EXTENSION_IPC_CHANNELS.executeCommand,
      commandId,
      args ?? [],
      folderPath,
    ),
  setExtensionEnabled: (
    extensionId: string,
    enabled: boolean,
    folderPath?: string | null,
  ): Promise<ExtensionActionResult> =>
    ipcRenderer.invoke(
      EXTENSION_IPC_CHANNELS.setEnabled,
      extensionId,
      enabled,
      folderPath,
    ),
  reloadExtensions: (
    folderPath?: string | null,
  ): Promise<ExtensionActionResult> =>
    ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.reload, folderPath),
  openExtensionsFolder: (
    folderPath?: string | null,
  ): Promise<ExtensionActionResult> =>
    ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.openFolder, folderPath),
  listExtensionMarketplace: (): Promise<ExtensionMarketplaceState> =>
    ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.marketplace),
  installExtension: (
    extensionId: string,
    folderPath?: string | null,
  ): Promise<ExtensionActionResult> =>
    ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.install, extensionId, folderPath),
  uninstallExtension: (
    extensionId: string,
    folderPath?: string | null,
  ): Promise<ExtensionActionResult> =>
    ipcRenderer.invoke(
      EXTENSION_IPC_CHANNELS.uninstall,
      extensionId,
      folderPath,
    ),
  getExtensionReadme: (extensionId: string): Promise<ExtensionReadmeResult> =>
    ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.getReadme, extensionId),
  getExtensionReadmeAssetUrls: (
    extensionId: string,
    relativePaths: string[],
  ): Promise<ExtensionReadmeAssetUrlsResult> =>
    ipcRenderer.invoke(
      EXTENSION_IPC_CHANNELS.getReadmeAssetUrls,
      extensionId,
      relativePaths,
    ),
  listThemeMarketplace: (): Promise<ExtensionMarketplaceState> =>
    ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.themeMarketplace),
  installThemeExtension: (
    extensionId: string,
    folderPath?: string | null,
  ): Promise<ExtensionActionResult> =>
    ipcRenderer.invoke(
      EXTENSION_IPC_CHANNELS.installTheme,
      extensionId,
      folderPath,
    ),
  shouldRestoreSession: (): Promise<boolean> =>
    ipcRenderer.invoke("app:shouldRestoreSession"),
  loadWorkspaceSession: (): Promise<unknown | null> =>
    ipcRenderer.invoke("session:load"),
  saveWorkspaceSession: (session: unknown): Promise<void> =>
    ipcRenderer.invoke("session:save", session),
  clearWorkspaceSession: (): Promise<void> =>
    ipcRenderer.invoke("session:clear"),
  openDevTools: (): Promise<void> => ipcRenderer.invoke("app:openDevTools"),
  isDev: (): Promise<boolean> => ipcRenderer.invoke("app:isDev"),
  getFinderSyncEnabled: (): Promise<boolean> =>
    ipcRenderer.invoke("finderSync:getEnabled"),
  setFinderSyncEnabled: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke("finderSync:setEnabled", enabled),
  checkForUpdates: (): Promise<UpdateInfo> =>
    ipcRenderer.invoke("app:checkForUpdates"),
  // The renderer can request updater actions, but it still cannot touch
  // electron-updater directly. Keeping these as IPC calls means download,
  // install, and restart control stay in the main process where Electron
  // expects them, while React only renders state and user intent.
  getUpdateInstallState: (): Promise<UpdateInstallState> =>
    ipcRenderer.invoke("app:getUpdateInstallState"),
  downloadUpdate: (): Promise<UpdateActionResult> =>
    ipcRenderer.invoke("app:downloadUpdate"),
  installUpdate: (): Promise<UpdateActionResult> =>
    ipcRenderer.invoke("app:installUpdate"),
  openUpdatePage: (releaseUrl?: string) =>
    ipcRenderer.invoke("app:openUpdatePage", releaseUrl),
  openExternalLink: (href: string): Promise<void> =>
    ipcRenderer.invoke("shell:openExternal", href),
  getHtmlPreviewTarget: (
    filePath: string,
    folderPath?: string | null,
  ): Promise<HtmlPreviewActionResult> =>
    ipcRenderer.invoke("htmlPreview:getTarget", filePath, folderPath),
  openHtmlPreviewInBrowser: (
    filePath: string,
    folderPath?: string | null,
  ): Promise<HtmlPreviewActionResult> =>
    ipcRenderer.invoke("htmlPreview:openExternal", filePath, folderPath),
  getExtensionWebviewTarget: (
    extensionId: string,
  ): Promise<ExtensionWebviewActionResult> =>
    ipcRenderer.invoke("extensions:getWebviewTarget", extensionId),
  copyText: (text: string) => ipcRenderer.invoke("clipboard:writeText", text),
  copyImage: (dataUrl: string): Promise<void> =>
    ipcRenderer.invoke("clipboard:writeImage", dataUrl),
  saveCodeSnapshot: (
    suggestedName: string,
    dataUrl: string,
  ): Promise<string | null> =>
    ipcRenderer.invoke("dialog:saveCodeSnapshot", suggestedName, dataUrl),
  importExternalEntries: (
    files: File[],
    targetDir: string,
  ): Promise<
    Array<{ sourcePath: string; targetPath: string; isDir: boolean }>
  > => {
    const sourcePaths = files
      .map((file) => webUtils.getPathForFile(file))
      .filter((path) => path.length > 0);
    return ipcRenderer.invoke("fs:importEntries", sourcePaths, targetDir);
  },
  watchFile: (path: string) => ipcRenderer.invoke("fs:watch", path),
  unwatchFile: (path: string) => ipcRenderer.invoke("fs:unwatch", path),
  watchFolder: (path: string) => ipcRenderer.invoke("fs:watchFolder", path),
  unwatchFolder: () => ipcRenderer.invoke("fs:unwatchFolder"),
  listProjectFiles: (
    folderPath: string,
  ): Promise<Array<{ name: string; path: string; is_dir: false }>> =>
    ipcRenderer.invoke("fs:listProjectFiles", folderPath),
  getWorkspaceIndex: (
    folderPath: string,
  ): Promise<WorkspaceIndexSummary | null> =>
    ipcRenderer.invoke("fs:getWorkspaceIndex", folderPath),
  onFileChanged: (
    callback: (data: { path: string; content: string }) => void,
  ) => {
    const handler = (_: unknown, data: { path: string; content: string }) =>
      callback(data);
    ipcRenderer.on("fs:fileChanged", handler);
    return () => ipcRenderer.removeListener("fs:fileChanged", handler);
  },
  // notifies renderer when any file is created, deleted, or renamed in the folder
  onFolderChanged: (callback: (data?: FolderChangeEvent) => void) => {
    const handler = (_: unknown, data?: FolderChangeEvent) => callback(data);
    ipcRenderer.on("fs:folderChanged", handler);
    return () => ipcRenderer.removeListener("fs:folderChanged", handler);
  },
  onGitChanged: (callback: (event?: { folderPath?: string }) => void) => {
    const handler = (_: unknown, event?: { folderPath?: string }) =>
      callback(event);
    ipcRenderer.on("git:changed", handler);
    return () => ipcRenderer.removeListener("git:changed", handler);
  },
  onAiChatStreamEvent: (callback: (event: AiChatStreamEvent) => void) => {
    const handler = (_: unknown, event: AiChatStreamEvent) => callback(event);
    ipcRenderer.on("ai:chatStreamEvent", handler);
    return () => ipcRenderer.removeListener("ai:chatStreamEvent", handler);
  },
  onAiPullEvent: (callback: (event: AiPullEvent) => void) => {
    const handler = (_: unknown, event: AiPullEvent) => callback(event);
    ipcRenderer.on("ai:pullEvent", handler);
    return () => ipcRenderer.removeListener("ai:pullEvent", handler);
  },
  onAiRuntimeChanged: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on("ai:runtimeChanged", handler);
    return () => ipcRenderer.removeListener("ai:runtimeChanged", handler);
  },
  onManagedLanguageToolProgress: (
    callback: (event: ManagedLanguageToolProgress) => void,
  ) => {
    const handler = (_: unknown, event: ManagedLanguageToolProgress) =>
      callback(event);
    ipcRenderer.on("languageTools:progress", handler);
    return () => ipcRenderer.removeListener("languageTools:progress", handler);
  },
  onDebuggerEvent: (callback: (event: DapClientEvent) => void) => {
    const handler = (_event: unknown, event: DapClientEvent) => callback(event);
    ipcRenderer.on("debugger:event", handler);
    return () => ipcRenderer.removeListener("debugger:event", handler);
  },
  onTaskOutput: (callback: (event: TaskOutputEvent) => void) => {
    const handler = (_: unknown, event: TaskOutputEvent) => callback(event);
    ipcRenderer.on("task:output", handler);
    return () => ipcRenderer.removeListener("task:output", handler);
  },
  onTaskFinished: (callback: (event: TaskFinishedEvent) => void) => {
    const handler = (_: unknown, event: TaskFinishedEvent) => callback(event);
    ipcRenderer.on("task:finished", handler);
    return () => ipcRenderer.removeListener("task:finished", handler);
  },
  onTestOutput: (callback: (event: TestOutputEvent) => void) => {
    const handler = (_: unknown, event: TestOutputEvent) => callback(event);
    ipcRenderer.on("tests:output", handler);
    return () => ipcRenderer.removeListener("tests:output", handler);
  },
  onTestFinished: (callback: (event: TestFinishedEvent) => void) => {
    const handler = (_: unknown, event: TestFinishedEvent) => callback(event);
    ipcRenderer.on("tests:finished", handler);
    return () => ipcRenderer.removeListener("tests:finished", handler);
  },
  // Updater events can happen after the modal closes or before it opens. This
  // subscription gives App a single source of truth so any update surface can
  // render the current phase without polling or duplicating updater logic.
  onUpdateState: (callback: (state: UpdateInstallState) => void) => {
    const handler = (_: unknown, state: UpdateInstallState) => callback(state);
    ipcRenderer.on("app:updateState", handler);
    return () => ipcRenderer.removeListener("app:updateState", handler);
  },
  onHtmlPreviewChanged: (
    callback: (event: { path: string; serverId: string | null }) => void,
  ) => {
    const handler = (
      _: unknown,
      event: { path: string; serverId: string | null },
    ) => callback(event);
    ipcRenderer.on("htmlPreview:changed", handler);
    return () => ipcRenderer.removeListener("htmlPreview:changed", handler);
  },
  onHtmlPreviewConsole: (
    callback: (event: HtmlPreviewConsoleEvent) => void,
  ) => {
    const handler = (_: unknown, event: HtmlPreviewConsoleEvent) =>
      callback(event);
    ipcRenderer.on("htmlPreview:console", handler);
    return () => ipcRenderer.removeListener("htmlPreview:console", handler);
  },
  onMenuCommand: (callback: (command: AxonCommand) => void) => {
    const handler = (_: unknown, command: AxonCommand) => callback(command);
    ipcRenderer.on("menu:command", handler);
    return () => ipcRenderer.removeListener("menu:command", handler);
  },
  setAutoSaveMenuChecked: (checked: boolean): Promise<void> =>
    ipcRenderer.invoke("menu:setAutoSaveChecked", checked),

  spotify: {
    auth: (): Promise<SpotifyAuthResult> => ipcRenderer.invoke("spotify:auth"),
    disconnect: (): Promise<SpotifyActionResult> =>
      ipcRenderer.invoke("spotify:disconnect"),
    getStatus: (): Promise<SpotifyStatusResult> =>
      ipcRenderer.invoke("spotify:status"),
    getPlaylists: (): Promise<SpotifyPlaylistsResult> =>
      ipcRenderer.invoke("spotify:playlists"),
    getPlaylistTracks: (
      playlistId: string,
      offset: number,
    ): Promise<{
      ok: boolean;
      items: unknown[];
      total: number;
      next: string | null;
    }> => ipcRenderer.invoke("spotify:playlistTracks", playlistId, offset),
    getLikedTracks: (offset: number): Promise<SpotifyTracksResult> =>
      ipcRenderer.invoke("spotify:likedTracks", offset),
    getPlaybackState: (): Promise<SpotifyPlaybackResult> =>
      ipcRenderer.invoke("spotify:playbackState"),
    getDevices: (): Promise<SpotifyDevicesResult> =>
      ipcRenderer.invoke("spotify:devices"),
    play: (request: SpotifyPlayTrackRequest): Promise<SpotifyActionResult> =>
      ipcRenderer.invoke("spotify:play", request),
    pause: (): Promise<SpotifyActionResult> =>
      ipcRenderer.invoke("spotify:pause"),
    next: (): Promise<SpotifyActionResult> =>
      ipcRenderer.invoke("spotify:next"),
    previous: (): Promise<SpotifyActionResult> =>
      ipcRenderer.invoke("spotify:previous"),
    seek: (positionMs: number): Promise<SpotifyActionResult> =>
      ipcRenderer.invoke("spotify:seek", positionMs),
    setVolume: (volumePercent: number): Promise<SpotifyActionResult> =>
      ipcRenderer.invoke("spotify:setVolume", volumePercent),
    setShuffle: (state: boolean): Promise<SpotifyActionResult> =>
      ipcRenderer.invoke("spotify:setShuffle", state),
    setRepeat: (
      state: "off" | "track" | "context",
    ): Promise<SpotifyActionResult> =>
      ipcRenderer.invoke("spotify:setRepeat", state),
    onConnected: (callback: () => void) => {
      const handler = () => callback();
      ipcRenderer.on("spotify:connected", handler);
      // Return cleanup so React useEffect can remove the listener on unmount.
      return () => ipcRenderer.removeListener("spotify:connected", handler);
    },
  },
});
