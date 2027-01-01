/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { AxonCommand } from "../../shared/commands/commands";
import type {
    AgentResumeRequest,
    CliToolInstallResult,
    CliToolStatus,
    CoreRequest,
    CoreResponse,
    OpenWorkspaceFolder,
} from "../../shared/core/app";
import type { EditorDiagnostic } from "@axon-builtin-problems/lib/diagnostics";
import type { FolderChangeEvent } from "../../shared/workspace/fs";
import type {
    ExtensionActionResult,
    ExtensionCommandExecutionResult,
    ExtensionMarketplaceState,
    ExtensionReadmeResult,
    ExtensionReadmeAssetUrlsResult,
    ExtensionState,
    ExtensionsWindowIntent,
} from "../../shared/extensions/extensions";
import type {
    GitActionResult,
    GitBlameResult,
    GitBranchAction,
    GitBranchListResult,
    GitCloneResult,
    GitCloneProgressEvent,
    GitConflictListResult,
    GitConflictResolution,
    GitCommitDiffResult,
    GitCommitResult,
    GitDiffResult,
    GitGraphResult,
    GitHistoryCommit,
    GitHistoryResult,
    GitStashAction,
    GitStashListResult,
    GitStatusResult,
    GitWorktreeAction,
    GitWorktreeListResult,
} from "../../shared/workspace/git";
import type {
    HtmlPreviewActionResult,
    HtmlPreviewConsoleEvent,
} from "../../shared/extensions/htmlPreview";
import type { ExtensionWebviewActionResult } from "../../shared/extensions/extensionWebview";
import type {
    ExtensionPreviewOpenEvent,
    PreviewOpenResult,
} from "../../shared/extensions/preview";
import type { TabsHostRequest, TabsHostResult } from "../../shared/tabs/tabs";
import type {
    TerminalApiEvent,
    TerminalApiHostRequest,
    TerminalApiHostResult,
} from "../../shared/terminal/terminalApi";
import type { TerminalLaunchOptions } from "../../shared/terminal/terminalLaunch";
import type {
    AgentApiEventMessage,
    AgentApiHostRequest,
    AgentApiHostResult,
} from "../../shared/agent/agentApi";
import type {
    WorkspaceApiHostRequest,
    WorkspaceApiHostResult,
} from "../../shared/workspace/extensionApi/workspaceApi";
import type {
    GitApiHostRequest,
    GitApiHostResult,
} from "../../shared/git/extensionApi/gitApi";
import type {
    SettingsApiEventMessage,
    SettingsApiHostRequest,
    SettingsApiHostResult,
} from "../../shared/core/extensionApi/settingsApi";
import type {
    TasksApiEventMessage,
    TasksApiHostRequest,
    TasksApiHostResult,
} from "../../shared/tasks/extensionApi/tasksApi";
import type {
    TestingApiEventMessage,
    TestingApiHostRequest,
    TestingApiHostResult,
} from "../../shared/testing/extensionApi/testingApi";
import type {
    DebugApiEventMessage,
    DebugApiHostRequest,
    DebugApiHostResult,
} from "../../shared/debug/extensionApi/debugApi";
import type {
    LanguagesApiEventMessage,
    LanguagesApiHostRequest,
    LanguagesApiHostResult,
} from "../../shared/languages/extensionApi/languagesApi";
import type {
    WebviewApiHostRequest,
    WebviewApiHostResult,
} from "../../shared/webview/extensionApi/webviewApi";
import type {
    OutputApiHostRequest,
    OutputApiHostResult,
} from "../../shared/output/extensionApi/outputApi";
import type {
    ToastApiHostRequest,
    ToastApiHostResult,
    ToastOpenMarkdownRequest,
    ToastOpenMarkdownResult,
} from "../../shared/toast/extensionApi/toastApi";
import type { WorkspaceFilesChangedEvent } from "@axon/workspace-api";
import type { WorkspaceIndexSummary } from "../../shared/workspace/workspaceIndex";
import type {
    PlanningBoardItem,
    PlanningChangedEvent,
    PlanningDocument,
    SavePlanningBoardItemInput,
    SavePlanningDocumentInput,
} from "../../shared/planning/planning";
import type { LocalHistorySnapshot } from "../../shared/editor/history/localHistory";
import type {
    LanguageServerCodeActionRequest,
    LanguageServerCodeActionResult,
    LanguageServerCompletionRequest,
    LanguageServerCompletionResolveRequest,
    LanguageServerCompletionResult,
    LanguageServerDefinitionRequest,
    LanguageServerDefinitionResult,
    LanguageServerDiagnosticsRefreshResult,
    LanguageServerDocumentSyncRequest,
    LanguageServerExecuteCommandRequest,
    LanguageServerExecuteCommandResult,
    LanguageServerFormatRequest,
    LanguageServerFormatResult,
    LanguageServerHoverRequest,
    LanguageServerHoverResult,
    LanguageServerLifecycleResult,
    LanguageServerReferencesRequest,
    LanguageServerReferencesResult,
    LanguageServerRenameRequest,
    LanguageServerRenameResult,
    LanguageServerSemanticTokensRequest,
    LanguageServerSemanticTokensResult,
    LanguageServerSignatureHelpRequest,
    LanguageServerSignatureHelpResult,
    LanguageServerStartForFileRequest,
    LanguageServerStatus,
    PythonWorkspaceEnvironmentStatus,
} from "../../shared/editor/language/lsp/lsp";
import type {
    ManagedLanguageToolId,
    ManagedLanguageToolInstallResult,
    ManagedLanguageToolProgress,
    ManagedLanguageToolStatus,
} from "../../shared/editor/language/tools/languageTools";
import type {
    DebuggerAdapterId,
    DebuggerAdapterInstallResult,
    DebuggerAdapterStatus,
} from "../../shared/editor/debugging/debugger";
import type {
    DapClientEvent,
    DapLaunchRequest,
    DapSessionSnapshot,
} from "../../shared/editor/debugging/dap";
import type {
    SpotifyActionResult,
    SpotifyAuthResult,
    SpotifyDevicesResult,
    SpotifyPlaybackResult,
    SpotifyPlaylistsResult,
    SpotifyPlayTrackRequest,
    SpotifyStatusResult,
    SpotifyTracksResult,
} from "../../shared/extensions/spotify";
import type {
    AppGlassMode,
    AxonSettings,
    CustomFont,
} from "../../shared/core/settings";
import type {
    TaskFinishedEvent,
    TaskOutputEvent,
    TaskRunResult,
    TaskStopResult,
    WorkspaceTask,
} from "../../shared/extensions/tasks";
import type {
    TestDiscoveryResult,
    TestFinishedEvent,
    TestOutputEvent,
    TestRunResult,
    TestStopResult,
} from "../../shared/editor/testing/tests";
import type {
    UpdateActionResult,
    UpdateInfo,
    UpdateInstallState,
} from "../../shared/core/updates";
import type { AppInfo } from "../shared/components/about/AboutContent";
import type {
    TerminalSurfaceDockMode,
    TerminalWindowHandoff,
} from "../../shared/terminal/terminalWindow";
import type {
    AiChatRequest,
    AiChatResult,
    AiChatStreamEvent,
    AiChatStreamStarted,
    AiInlineCompletionRequest,
    AiInlineCompletionResult,
    AiModelInfo,
    AiProjectContext,
    AiPullEvent,
    AiPullStarted,
    AiRuntimeStatus,
    AiUiToolResult,
} from "../../shared/ai/ai";
import type {
    AgentConversationRecord,
    AgentConversationSnapshot,
} from "../../shared/ai/agentConversations";

declare global {
    interface Window {
        axonCompletionWorkspacePath?: string | null;
        axonEditorSettings?: AxonSettings;
        axon: {
            // Present only in the dedicated Settings, Terminal, and About windows;
            // undefined in editor windows. Each surface boots its own slim mount
            // instead of the full editor app shell.
            surface?: "settings" | "terminal" | "about";
            platform: string;
            isWindowFullScreen: () => Promise<boolean>;
            setWindowButtonVisibility: (visible: boolean) => Promise<void>;
            onWindowFullScreenChanged: (
                callback: (isFullScreen: boolean) => void,
            ) => () => void;
            coreRequest: (request: CoreRequest) => Promise<CoreResponse>;
            cancelCoreRequest: (requestId: string) => Promise<boolean>;
            createTerminalTicket: (
                workingDirectory: string | null,
                launch?: TerminalLaunchOptions,
            ) => Promise<string>;
            getTerminalCommandHistory: () => Promise<string[]>;
            openTerminalWindow: (
                handoff: TerminalWindowHandoff,
            ) => Promise<void>;
            closeTerminalWindow: (
                dockMode: TerminalSurfaceDockMode,
            ) => Promise<void>;
            onTerminalDocked: (
                callback: (handoff: TerminalWindowHandoff | null) => void,
            ) => () => void;
            // Present only in the dedicated Terminal window preload; undefined in
            // editor windows. The narrow preload exposes the dock handshake while
            // the editor surface only drives the window lifecycle.
            getTerminalWindowHandoff?: () => Promise<TerminalWindowHandoff | null>;
            onTerminalDockRequest?: (callback: () => void) => () => void;
            dockTerminalWindow?: (
                handoff: TerminalWindowHandoff,
            ) => Promise<void>;
            getLocalAssetUrl: (filePath: string) => Promise<string>;
            openLocalAsset: (filePath: string) => Promise<void>;
            openFolder: () => Promise<string | null>;
            authorizeWorkspaceRoot: (rootPath: string) => Promise<string>;
            authorizeDroppedWorkspace: (files: File[]) => Promise<string>;
            authorizeDroppedFiles: (
                files: File[],
                rootPath?: string | null,
            ) => Promise<string[]>;
            readTextFile: (
                filePath: string,
                rootPath: string,
            ) => Promise<{
                path: string;
                content: string | null;
                readOnly: boolean;
                external: boolean;
            }>;
            writeTextFile: (
                filePath: string,
                content: string,
                rootPath: string,
            ) => Promise<void>;
            saveFileAs: (
                suggestedPath: string,
                content: string,
            ) => Promise<string | null>;
            saveMarkdownPdf: (
                suggestedName: string,
                documentHtml: string,
            ) => Promise<string | null>;
            getCliToolStatus: () => Promise<CliToolStatus>;
            installCliTool: () => Promise<CliToolInstallResult>;
            updateOpenWorkspaceFolders: (
                folderPaths: string[],
            ) => Promise<OpenWorkspaceFolder[]>;
            listOpenWorkspaceFolders: () => Promise<OpenWorkspaceFolder[]>;
            focusOpenWorkspaceWindow: (rendererId: number) => Promise<boolean>;
            onOpenWorkspaceFoldersChanged: (
                callback: (folders: OpenWorkspaceFolder[]) => void,
            ) => () => void;
            getAgentResumeRequest: () => Promise<AgentResumeRequest | null>;
            saveAgentResumeRequest: (
                request: AgentResumeRequest,
            ) => Promise<boolean>;
            onAgentResumeRequest: (
                callback: (request: AgentResumeRequest) => void,
            ) => () => void;
            loadAgentConversations: (
                folderPath: string | null,
            ) => Promise<AgentConversationSnapshot | null>;
            saveAgentConversations: (
                folderPath: string | null,
                state: AgentConversationSnapshot,
            ) => Promise<void>;
            saveAgentConversation: (
                folderPath: string | null,
                conversation: AgentConversationRecord,
                activeId: string,
            ) => Promise<void>;
            onCliOpenFolder: (
                callback: (folderPath: string) => void,
            ) => () => void;
            onCliOpenFile: (callback: (filePath: string) => void) => () => void;
            getFinderSyncEnabled: () => Promise<boolean>;
            setFinderSyncEnabled: (enabled: boolean) => Promise<boolean>;
            importFont: () => Promise<CustomFont | null>;
            listAvailableFonts: () => Promise<CustomFont[]>;
            selectEditorBackgroundImage: () => Promise<string | null>;
            selectPythonVirtualEnv: (folderPath?: string | null) => Promise<{
                virtualEnvPath: string;
                interpreterPath: string;
            } | null>;
            getSettings: (folderPath?: string | null) => Promise<AxonSettings>;
            previewSettings: (settings: AxonSettings) => Promise<void>;
            getPythonWorkspaceEnvironment: (
                folderPath?: string | null,
                activeLanguageId?: string,
            ) => Promise<PythonWorkspaceEnvironmentStatus>;
            updateSettings: (
                settings: AxonSettings,
                folderPath?: string | null,
            ) => Promise<AxonSettings>;
            setWindowGlass: (
                mode: AppGlassMode,
                opaqueBackground: string,
                appearance: "light" | "dark",
            ) => Promise<void>;
            refreshWindowGlass: () => Promise<void>;
            ensureSettingsFile: (
                folderPath?: string | null,
                settings?: AxonSettings,
            ) => Promise<string>;
            openSettingsWindow: (folderPath?: string | null) => Promise<void>;
            closeSettingsWindow: () => Promise<void>;
            getSettingsWorkspace?: () => Promise<string | null>;
            onSettingsWorkspaceChanged?: (
                callback: (folderPath: string | null) => void,
            ) => () => void;
            onSettingsPreview: (
                callback: (settings: AxonSettings) => void,
            ) => () => void;
            onSettingsChanged: (
                callback: (settings: AxonSettings) => void,
            ) => () => void;
            onSettingsAction: (
                callback: (
                    action: "openLanguageTools" | "openExtensions" | "viewLogs",
                ) => void,
            ) => () => void;
            previewSettings?: (settings: AxonSettings) => Promise<void>;
            sendSettingsAction?: (
                action: "openLanguageTools" | "openExtensions" | "viewLogs",
            ) => Promise<void>;
            getProjectDiagnostics: (
                folderPath: string,
            ) => Promise<EditorDiagnostic[]>;
            exportAgentDiagnostics: (snapshot: {
                workspace: string;
                updatedAt: string;
                diagnostics: EditorDiagnostic[];
            }) => Promise<{ ok: boolean }>;
            listPlanningDocuments: (
                folderPath: string,
            ) => Promise<PlanningDocument[]>;
            savePlanningDocument: (
                folderPath: string,
                input: SavePlanningDocumentInput,
            ) => Promise<PlanningDocument>;
            deletePlanningDocument: (
                folderPath: string,
                id: string,
            ) => Promise<boolean>;
            movePlanningCard: (
                folderPath: string,
                id: string,
                x: number,
                y: number,
            ) => Promise<boolean>;
            listBoardItems: (
                folderPath: string,
            ) => Promise<PlanningBoardItem[]>;
            saveBoardItem: (
                folderPath: string,
                input: SavePlanningBoardItemInput,
            ) => Promise<PlanningBoardItem>;
            deleteBoardItem: (
                folderPath: string,
                id: string,
            ) => Promise<boolean>;
            onPlanningChanged: (
                callback: (event: PlanningChangedEvent) => void,
            ) => () => void;
            createLocalHistorySnapshot: (
                folderPath: string,
                filePath: string,
                content: string,
            ) => Promise<LocalHistorySnapshot | null>;
            listLocalHistory: (
                folderPath: string,
                filePath: string,
            ) => Promise<LocalHistorySnapshot[]>;
            getLocalHistorySnapshot: (
                folderPath: string,
                filePath: string,
                id: string,
            ) => Promise<LocalHistorySnapshot | null>;
            listAiModels: (
                folderPath?: string | null,
            ) => Promise<AiModelInfo[]>;
            getAiProjectContext: (
                folderPath: string,
            ) => Promise<AiProjectContext>;
            getAiRuntimeStatus: (
                folderPath?: string | null,
            ) => Promise<AiRuntimeStatus>;
            reconnectOpenCode: (folderPath?: string | null) => Promise<boolean>;
            runAiChat: (request: AiChatRequest) => Promise<AiChatResult>;
            runAiChatStream: (
                request: AiChatRequest,
            ) => Promise<AiChatStreamStarted>;
            getInlineAiCompletion: (
                request: AiInlineCompletionRequest,
            ) => Promise<AiInlineCompletionResult>;
            cancelAiChatStream: (requestId: string) => Promise<boolean>;
            reportAiUiToolResult: (result: AiUiToolResult) => Promise<boolean>;
            pullAiModel: (model: string) => Promise<AiPullStarted>;
            cancelAiModelPull: (requestId: string) => Promise<boolean>;
            getLanguageServerStatus: (
                folderPath: string,
            ) => Promise<LanguageServerStatus[]>;
            getWorkspaceLanguageServerStatus: (
                folderPath: string,
                languageId: string,
            ) => Promise<LanguageServerStatus[]>;
            startLanguageServers: (
                folderPath: string,
            ) => Promise<LanguageServerLifecycleResult>;
            startLanguageServerForLanguage: (
                request: LanguageServerStartForFileRequest,
            ) => Promise<LanguageServerLifecycleResult>;
            refreshLanguageServerDiagnostics: (
                folderPath: string,
            ) => Promise<LanguageServerDiagnosticsRefreshResult>;
            getManagedLanguageToolRecommendation: (
                languageId: string,
            ) => Promise<ManagedLanguageToolStatus | null>;
            getManagedLanguageToolStatusForLanguage: (
                languageId: string,
            ) => Promise<ManagedLanguageToolStatus | null>;
            getManagedLanguageToolStatus: (
                id: ManagedLanguageToolId,
            ) => Promise<ManagedLanguageToolStatus>;
            listManagedLanguageTools: () => Promise<
                ManagedLanguageToolStatus[]
            >;
            getManagedLanguageToolInstallProgress: (
                id: ManagedLanguageToolId,
            ) => Promise<ManagedLanguageToolProgress | null>;
            listManagedLanguageToolInstallProgress: () => Promise<
                ManagedLanguageToolProgress[]
            >;
            installManagedLanguageTool: (
                id: ManagedLanguageToolId,
            ) => Promise<ManagedLanguageToolInstallResult>;
            cancelManagedLanguageToolInstall: (
                id: ManagedLanguageToolId,
            ) => Promise<boolean>;
            uninstallManagedLanguageTool: (
                id: ManagedLanguageToolId,
            ) => Promise<ManagedLanguageToolInstallResult>;
            listDebuggerAdapters: () => Promise<DebuggerAdapterStatus[]>;
            installDebuggerAdapter: (
                id: DebuggerAdapterId,
            ) => Promise<DebuggerAdapterInstallResult>;
            startDebuggerSession: (
                request: DapLaunchRequest,
            ) => Promise<DapSessionSnapshot>;
            requestDebugger: (
                sessionId: string,
                command: string,
                argumentsValue?: Record<string, unknown>,
            ) => Promise<unknown>;
            selectDebuggerFrame: (
                sessionId: string,
                frameId: number,
            ) => Promise<DapSessionSnapshot>;
            stopDebuggerSession: (sessionId: string) => Promise<boolean>;
            getDebuggerSnapshot: (
                sessionId: string,
            ) => Promise<DapSessionSnapshot | null>;
            onDebuggerEvent: (
                callback: (event: DapClientEvent) => void,
            ) => () => void;
            onManagedLanguageToolProgress: (
                callback: (event: ManagedLanguageToolProgress) => void,
            ) => () => void;
            stopLanguageServers: (
                folderPath: string,
            ) => Promise<LanguageServerLifecycleResult>;
            getLanguageServerCompletions: (
                request: LanguageServerCompletionRequest,
            ) => Promise<LanguageServerCompletionResult>;
            resolveLanguageServerCompletion: (
                request: LanguageServerCompletionResolveRequest,
            ) => Promise<LanguageServerCompletionResult>;
            syncLanguageServerDocument: (
                request: LanguageServerDocumentSyncRequest,
            ) => Promise<void>;
            getLanguageServerHover: (
                request: LanguageServerHoverRequest,
            ) => Promise<LanguageServerHoverResult>;
            getLanguageServerDefinitions: (
                request: LanguageServerDefinitionRequest,
            ) => Promise<LanguageServerDefinitionResult>;
            getLanguageServerReferences: (
                request: LanguageServerReferencesRequest,
            ) => Promise<LanguageServerReferencesResult>;
            renameLanguageServerSymbol: (
                request: LanguageServerRenameRequest,
            ) => Promise<LanguageServerRenameResult>;
            formatLanguageServerDocument: (
                request: LanguageServerFormatRequest,
            ) => Promise<LanguageServerFormatResult>;
            getLanguageServerSignatureHelp: (
                request: LanguageServerSignatureHelpRequest,
            ) => Promise<LanguageServerSignatureHelpResult>;
            getLanguageServerSemanticTokens: (
                request: LanguageServerSemanticTokensRequest,
            ) => Promise<LanguageServerSemanticTokensResult>;
            getLanguageServerCodeActions: (
                request: LanguageServerCodeActionRequest,
            ) => Promise<LanguageServerCodeActionResult>;
            executeLanguageServerCommand: (
                request: LanguageServerExecuteCommandRequest,
            ) => Promise<LanguageServerExecuteCommandResult>;
            onLanguageServerDiagnostics: (
                callback: (event: {
                    folderPath: string;
                    filePath: string;
                    serverId: string;
                    diagnostics: EditorDiagnostic[];
                }) => void,
            ) => () => void;
            onLanguageServerLog: (
                callback: (event: {
                    folderPath: string;
                    serverId: string;
                    level: "info" | "error";
                    message: string;
                }) => void,
            ) => () => void;
            listWorkspaceTasks: (
                folderPath: string,
            ) => Promise<WorkspaceTask[]>;
            runWorkspaceTask: (
                folderPath: string,
                taskId: string,
            ) => Promise<TaskRunResult>;
            stopWorkspaceTask: (runId?: string) => Promise<TaskStopResult>;
            discoverTests: (folderPath: string) => Promise<TestDiscoveryResult>;
            runTests: (
                folderPath: string,
                providerId: string,
                targetId?: string | null,
            ) => Promise<TestRunResult>;
            stopTests: (runId?: string) => Promise<TestStopResult>;
            getGitStatus: (folderPath: string) => Promise<GitStatusResult>;
            cloneGitRepository: (
                repositoryUrl: string,
                requestId: string,
            ) => Promise<GitCloneResult>;
            onGitCloneProgress: (
                callback: (event: GitCloneProgressEvent) => void,
            ) => () => void;
            getGitDiff: (
                folderPath: string,
                filePath: string,
                staged?: boolean,
                untracked?: boolean,
            ) => Promise<GitDiffResult>;
            getGitFileBase: (
                folderPath: string,
                filePath: string,
            ) => Promise<string>;
            getGitBlame: (
                folderPath: string,
                filePath: string,
            ) => Promise<GitBlameResult>;
            getGitHistory: (
                folderPath: string,
                filePath?: string | null,
            ) => Promise<GitHistoryResult>;
            getGitCommitDetail: (
                folderPath: string,
                hash: string,
            ) => Promise<GitHistoryCommit | null>;
            getGitCommitDiff: (
                folderPath: string,
                hash: string,
                filePath?: string | null,
                oldPath?: string | null,
            ) => Promise<GitCommitDiffResult>;
            runGitAction: (
                folderPath: string,
                filePath: string,
                action: "stage" | "unstage" | "discard",
            ) => Promise<GitActionResult>;
            commitGitChanges: (
                folderPath: string,
                message: string,
            ) => Promise<GitCommitResult>;
            listGitBranches: (
                folderPath: string,
            ) => Promise<GitBranchListResult>;
            runGitBranchAction: (
                folderPath: string,
                action: GitBranchAction,
            ) => Promise<GitActionResult>;
            listGitStashes: (folderPath: string) => Promise<GitStashListResult>;
            runGitStashAction: (
                folderPath: string,
                action: GitStashAction,
            ) => Promise<GitActionResult>;
            listGitConflicts: (
                folderPath: string,
            ) => Promise<GitConflictListResult>;
            resolveGitConflict: (
                folderPath: string,
                resolution: GitConflictResolution,
            ) => Promise<GitActionResult>;
            listGitWorktrees: (
                folderPath: string,
            ) => Promise<GitWorktreeListResult>;
            selectGitWorktreePath: (
                folderPath: string,
            ) => Promise<string | null>;
            runGitWorktreeAction: (
                folderPath: string,
                action: GitWorktreeAction,
            ) => Promise<GitActionResult>;
            getGitGraph: (folderPath: string) => Promise<GitGraphResult>;
            getAppInfo: () => Promise<AppInfo>;
            listExtensions: (
                folderPath?: string | null,
            ) => Promise<ExtensionState>;
            activateExtensionEvent: (
                activationEvent: string,
                folderPath?: string | null,
            ) => Promise<ExtensionActionResult>;
            executeExtensionCommand: (
                commandId: string,
                args?: unknown[],
                folderPath?: string | null,
            ) => Promise<ExtensionCommandExecutionResult>;
            onExtensionPreviewOpen: (
                callback: (event: ExtensionPreviewOpenEvent) => void,
            ) => () => void;
            reportExtensionPreviewOpenResult: (
                requestId: string,
                result: PreviewOpenResult,
            ) => void;
            onTabsHostRequest: (
                callback: (request: TabsHostRequest) => void,
            ) => () => void;
            reportTabsHostResult: (
                requestId: string,
                result: TabsHostResult,
            ) => void;
            onTerminalApiRequest: (
                callback: (request: TerminalApiHostRequest) => void,
            ) => () => void;
            reportTerminalApiResult: (
                requestId: string,
                result: TerminalApiHostResult,
            ) => void;
            reportTerminalApiEvent: (event: TerminalApiEvent) => void;
            onAgentApiRequest: (
                callback: (request: AgentApiHostRequest) => void,
            ) => () => void;
            reportAgentApiResult: (
                requestId: string,
                result: AgentApiHostResult,
            ) => void;
            reportAgentApiEvent: (message: AgentApiEventMessage) => void;
            onWorkspaceApiRequest: (
                callback: (request: WorkspaceApiHostRequest) => void,
            ) => () => void;
            reportWorkspaceApiResult: (
                requestId: string,
                result: WorkspaceApiHostResult,
            ) => void;
            reportWorkspaceApiFileChange: (
                event: WorkspaceFilesChangedEvent,
            ) => void;
            onGitApiRequest: (
                callback: (request: GitApiHostRequest) => void,
            ) => () => void;
            reportGitApiResult: (
                requestId: string,
                result: GitApiHostResult,
            ) => void;
            onSettingsApiRequest: (
                callback: (request: SettingsApiHostRequest) => void,
            ) => () => void;
            reportSettingsApiResult: (
                requestId: string,
                result: SettingsApiHostResult,
            ) => void;
            reportSettingsApiEvent: (message: SettingsApiEventMessage) => void;
            onTasksApiRequest: (
                callback: (request: TasksApiHostRequest) => void,
            ) => () => void;
            reportTasksApiResult: (
                requestId: string,
                result: TasksApiHostResult,
            ) => void;
            reportTasksApiEvent: (message: TasksApiEventMessage) => void;
            onTestingApiRequest: (
                callback: (request: TestingApiHostRequest) => void,
            ) => () => void;
            reportTestingApiResult: (
                requestId: string,
                result: TestingApiHostResult,
            ) => void;
            reportTestingApiEvent: (message: TestingApiEventMessage) => void;
            onDebugApiRequest: (
                callback: (request: DebugApiHostRequest) => void,
            ) => () => void;
            reportDebugApiResult: (
                requestId: string,
                result: DebugApiHostResult,
            ) => void;
            reportDebugApiEvent: (message: DebugApiEventMessage) => void;
            onLanguagesApiRequest: (
                callback: (request: LanguagesApiHostRequest) => void,
            ) => () => void;
            reportLanguagesApiResult: (
                requestId: string,
                result: LanguagesApiHostResult,
            ) => void;
            reportLanguagesApiEvent: (
                message: LanguagesApiEventMessage,
            ) => void;
            onWebviewApiRequest: (
                callback: (request: WebviewApiHostRequest) => void,
            ) => () => void;
            reportWebviewApiResult: (
                requestId: string,
                result: WebviewApiHostResult,
            ) => void;
            onOutputApiRequest: (
                callback: (request: OutputApiHostRequest) => void,
            ) => () => void;
            reportOutputApiResult: (
                requestId: string,
                result: OutputApiHostResult,
            ) => void;
            onToastApiRequest: (
                callback: (request: ToastApiHostRequest) => void,
            ) => () => void;
            reportToastApiResult: (
                requestId: string,
                result: ToastApiHostResult,
            ) => void;
            openToastMarkdown: (
                request: ToastOpenMarkdownRequest,
            ) => Promise<ToastOpenMarkdownResult>;
            setExtensionEnabled: (
                extensionId: string,
                enabled: boolean,
                folderPath?: string | null,
            ) => Promise<ExtensionActionResult>;
            reloadExtensions: (
                folderPath?: string | null,
            ) => Promise<ExtensionActionResult>;
            openExtensionsFolder: (
                folderPath?: string | null,
            ) => Promise<ExtensionActionResult>;
            openExtensionsWindow: (
                folderPath?: string | null,
                intent?: ExtensionsWindowIntent,
            ) => Promise<void>;
            openExtensionWebview?: (extensionId: string) => Promise<boolean>;
            onOpenExtensionWebviewRequest?: (
                callback: (extensionId: string) => void,
            ) => () => void;
            closeExtensionsWindow?: () => Promise<void>;
            getExtensionsWorkspace?: () => Promise<string | null>;
            onExtensionsWorkspaceChanged?: (
                callback: (folderPath: string | null) => void,
            ) => () => void;
            consumeExtensionsIntent?: () => Promise<ExtensionsWindowIntent | null>;
            onExtensionsIntent?: (
                callback: (intent: ExtensionsWindowIntent) => void,
            ) => () => void;
            onExtensionsStateChanged?: (
                callback: (state: ExtensionState) => void,
            ) => () => void;
            listExtensionMarketplace: () => Promise<ExtensionMarketplaceState>;
            installExtension: (
                extensionId: string,
                folderPath?: string | null,
            ) => Promise<ExtensionActionResult>;
            uninstallExtension: (
                extensionId: string,
                folderPath?: string | null,
            ) => Promise<ExtensionActionResult>;
            getExtensionReadme: (
                extensionId: string,
            ) => Promise<ExtensionReadmeResult>;
            getExtensionReadmeAssetUrls: (
                extensionId: string,
                relativePaths: string[],
            ) => Promise<ExtensionReadmeAssetUrlsResult>;
            getExtensionAssetUrls: (
                extensionId: string,
                relativePaths: string[],
            ) => Promise<ExtensionReadmeAssetUrlsResult>;
            listThemeMarketplace: () => Promise<ExtensionMarketplaceState>;
            installThemeExtension: (
                extensionId: string,
                folderPath?: string | null,
            ) => Promise<ExtensionActionResult>;
            shouldRestoreSession: () => Promise<boolean>;
            loadWorkspaceSession: () => Promise<unknown | null>;
            saveWorkspaceSession: (session: unknown) => Promise<void>;
            clearWorkspaceSession: () => Promise<void>;
            consumeCliOpenFolder: () => Promise<string | null>;
            consumeCliOpenFile: () => Promise<string | null>;
            openDevTools: () => Promise<void>;
            isDev: () => Promise<boolean>;
            checkForUpdates: () => Promise<UpdateInfo>;
            getUpdateInstallState: () => Promise<UpdateInstallState>;
            downloadUpdate: () => Promise<UpdateActionResult>;
            installUpdate: () => Promise<UpdateActionResult>;
            openUpdatePage: (releaseUrl?: string) => Promise<void>;
            // Present only in the dedicated About window preload; routes the update
            // button to an editor window that owns the install modal.
            openAboutWindow?: () => Promise<void>;
            openUpdateNotes?: () => Promise<boolean>;
            openExternalLink: (href: string) => Promise<void>;
            getHtmlPreviewTarget: (
                filePath: string,
                folderPath?: string | null,
            ) => Promise<HtmlPreviewActionResult>;
            openHtmlPreviewInBrowser: (
                filePath: string,
                folderPath?: string | null,
            ) => Promise<HtmlPreviewActionResult>;
            getExtensionWebviewTarget: (
                extensionId: string,
            ) => Promise<ExtensionWebviewActionResult>;
            copyText: (text: string) => Promise<void>;
            copyImage: (dataUrl: string) => Promise<void>;
            saveCodeSnapshot: (
                suggestedName: string,
                dataUrl: string,
            ) => Promise<string | null>;
            importExternalEntries: (
                files: File[],
                targetDir: string,
            ) => Promise<
                Array<{
                    sourcePath: string;
                    targetPath: string;
                    isDir: boolean;
                }>
            >;
            watchFile: (path: string) => Promise<void>;
            unwatchFile: (path: string) => Promise<void>;
            watchFolder: (path: string) => Promise<void>;
            unwatchFolder: () => Promise<void>;
            listProjectFiles: (
                folderPath: string,
            ) => Promise<Array<{ name: string; path: string; is_dir: false }>>;
            getWorkspaceIndex: (
                folderPath: string,
            ) => Promise<WorkspaceIndexSummary | null>;
            onFileChanged: (
                callback: (data: { path: string; content: string }) => void,
            ) => () => void;
            onFolderChanged: (
                callback: (data?: FolderChangeEvent) => void,
            ) => () => void;
            onGitChanged: (
                callback: (event?: {
                    folderPath?: string;
                    paths?: string[];
                }) => void,
            ) => () => void;
            onAiChatStreamEvent: (
                callback: (event: AiChatStreamEvent) => void,
            ) => () => void;
            onAiPullEvent: (
                callback: (event: AiPullEvent) => void,
            ) => () => void;
            onAiRuntimeChanged: (callback: () => void) => () => void;
            onTaskOutput: (
                callback: (event: TaskOutputEvent) => void,
            ) => () => void;
            onTaskFinished: (
                callback: (event: TaskFinishedEvent) => void,
            ) => () => void;
            onTestOutput: (
                callback: (event: TestOutputEvent) => void,
            ) => () => void;
            onTestFinished: (
                callback: (event: TestFinishedEvent) => void,
            ) => () => void;
            onUpdateState: (
                callback: (state: UpdateInstallState) => void,
            ) => () => void;
            onHtmlPreviewChanged: (
                callback: (event: {
                    path: string;
                    serverId: string | null;
                }) => void,
            ) => () => void;
            onHtmlPreviewConsole: (
                callback: (event: HtmlPreviewConsoleEvent) => void,
            ) => () => void;
            onMenuCommand: (
                callback: (command: AxonCommand) => void,
            ) => () => void;
            setAutoSaveMenuChecked: (checked: boolean) => Promise<void>;
            spotify: {
                auth: () => Promise<SpotifyAuthResult>;
                disconnect: () => Promise<SpotifyActionResult>;
                getStatus: () => Promise<SpotifyStatusResult>;
                getPlaylists: () => Promise<SpotifyPlaylistsResult>;
                getPlaylistTracks: (
                    playlistId: string,
                    offset: number,
                ) => Promise<{
                    ok: boolean;
                    items: unknown[];
                    total: number;
                    next: string | null;
                }>;
                getLikedTracks: (
                    offset: number,
                ) => Promise<SpotifyTracksResult>;
                getPlaybackState: () => Promise<SpotifyPlaybackResult>;
                getDevices: () => Promise<SpotifyDevicesResult>;
                play: (
                    request: SpotifyPlayTrackRequest,
                ) => Promise<SpotifyActionResult>;
                pause: () => Promise<SpotifyActionResult>;
                next: () => Promise<SpotifyActionResult>;
                previous: () => Promise<SpotifyActionResult>;
                seek: (positionMs: number) => Promise<SpotifyActionResult>;
                setVolume: (v: number) => Promise<SpotifyActionResult>;
                setShuffle: (state: boolean) => Promise<SpotifyActionResult>;
                setRepeat: (
                    state: "off" | "track" | "context",
                ) => Promise<SpotifyActionResult>;
                onConnected: (callback: () => void) => () => void;
            };
        };
    }
}

export {};
