/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { app, BrowserWindow, dialog, ipcMain, Menu, protocol } from "electron";
import { statSync } from "node:fs";
import path from "path";
import { execFile } from "child_process";
import { randomBytes, randomInt } from "crypto";
import { promisify } from "util";
import { registerLspHandlers } from "./lsp/handlers/handlers";
import {
  getActiveLanguageServerSessions,
  notifyLanguageServersOfFileChange,
  startLanguageServerForLanguage,
  stopAllLanguageServers,
  stopRelevantLanguageServers,
} from "./lsp/features";
import {
  notifyLanguageServer,
  notifyLanguageServerConfiguration,
} from "./lsp/session/session";
import { registerAppHandlers } from "./app/handlers";
import { registerFinderSyncHandlers } from "./app/integration/finderSync";
import { findCliOpenFileArgument, findCliOpenFolderArgument, hasCliOpenArgument } from "./app/integration/cliOpenFolder";
import { consumePendingAgentResumeRequest } from "./app/resumeRequest";
import { getAxonStateDirectory } from "./app/stateDirectory";
import { registerDiagnosticsHandlers } from "./diagnostics/handlers";
import { registerExtensionHandlers } from "./extensions/handlers";
import { registerFileWatcherHandlers } from "./fs/handlers/handlers";
import { invalidateWorkspaceIndex } from "./fs/workspace/workspaceIndex";
import {
  FileWatcherManager,
  shouldIgnoreWorkspaceWatchPath,
} from "./fs/watch/watcher";
import { registerGitHandlers } from "./git/handlers/handlers";
import { getGitWatchPaths } from "./git/core/git";
import { registerHtmlPreviewHandlers } from "./htmlPreview/handlers";
import { registerTaskHandlers } from "./tasks/handlers";
import { TaskManager } from "./tasks/tasks";
import { registerTestHandlers } from "./tests/handlers";
import { TestManager } from "./tests/tests";
import { HtmlPreviewServer } from "./htmlPreview/server";
import { registerExtensionWebviewHandlers } from "./extensions/host/webview/handlers";
import { ExtensionWebviewServer } from "./extensions/host/webview/server";
import { createWindow } from "./window/create/createWindow";
import { createSettingsWindow } from "./window/create/createSettingsWindow";
import { createAboutWindow } from "./window/about/createAboutWindow";
import { OpenWorkspaceRegistry } from "./window/workspace/openWorkspaceRegistry";
import { createTerminalWindowController } from "./terminal/windowController";
import { readSettingsFromDisk } from "./settings/store/io";
import { getAxonIconPath } from "./fonts/fonts";
import { registerSettingsHandlers } from "./settings/handlers/handlers";
import { registerUpdateHandlers } from "./updates/handlers";
import { UpdateManager } from "./updates/updater";
import { createMainProcessIpc } from "./core/ipc/ipc";
import {
  createBundledServiceController,
  type CoreRestartConfirmation,
} from "./core/process/process";
import {
  createTerminalShellResolver,
  registerCoreProxyHandlers,
} from "./core/proxy/proxy";
import { registerSpotifyHandlers } from "./spotify/handlers";
import { registerAiHandlers } from "./ai/handlers/handlers";
import { stopOpenCodeServer } from "./ai/providers/opencode/server/lifecycle";
import { setOpenCodeProvidersChangedListener } from "./ai/providers/opencode/server/providerWatcher";
import { registerManagedLanguageToolHandlers } from "./languageTools/manager/handlers";
import { ManagedLanguageToolManager } from "./languageTools/manager/manager";
import { warmUpAiRuntime } from "./ai/streaming/runtimeWarmup";
import { setClientId } from "./spotify/api";
import {
  registerWorkspaceCapabilityHandlers,
  WorkspaceCapabilityRegistry,
} from "./security/workspaceCapabilities";
import { commandSessionAllowlist } from "./security/commandSessionAllowlist";
import { AXON_SPOTIFY_CLIENT_ID } from "./generated/buildConfig";
import {
  handleSpotifyProtocolRequest,
  handleSpotifySecondInstanceArg,
  registerSpotifyOpenUrlHandler,
  registerSpotifyProtocolClient,
} from "./spotify/protocol";
import {
  allowedAssetProtocolOrigin,
  createAssetProtocolResponse,
} from "./security/assets/assetProtocol";
import {
  LocalAssetTicketRegistry,
  registerLocalAssetTicketHandler,
} from "./security/assets/localAssetTickets";
import {
  createExtensionAssetProtocolResponse,
  ExtensionAssetTicketRegistry,
} from "./extensions/host/assets/extensionAssetTickets";
import { configureExtensionAssetTickets } from "./extensions/host/service";
import {
  registerWindowSessionHandlers,
  WindowSessionStore,
} from "./app/sessions/windowSessionStore";
import {
  AgentConversationStore,
  registerAgentConversationHandlers,
} from "./ai/conversations";
import { registerTerminalHandlers } from "./terminal/handlers";
import { registerDebuggerHandlers } from "./debugger/handlers/handlers";
import { DebuggerAdapterManager } from "./debugger/setup/manager";
import { registerDapHandlers } from "./debugger/dap/handlers";
import { DapSessionManager } from "./debugger/dap/manager";
import { registerPlanningHandlers } from "./planning/handlers/registerPlanningHandlers";
import { registerLocalHistoryHandlers } from "./localHistory/handlers/registerLocalHistoryHandlers";

// Packaging is the source of truth, not NODE_ENV. A packaged build always runs
// production paths even if the parent shell exports NODE_ENV, and an unpackaged
// run must be explicitly started as development so it cannot mix the dev server
// with production resources or the installed app's profile.
const isDev = !app.isPackaged;
if (isDev && process.env.NODE_ENV !== "development") {
  console.error(
    "Axon is unpackaged. Start it with NODE_ENV=development so the dev server, profile, and core paths stay consistent.",
  );
  app.exit(1);
}
const axonDevServerUrl =
  process.env.AXON_DEV_SERVER_URL ?? "http://localhost:5173";
const hasSingleInstanceLock = isDev || app.requestSingleInstanceLock();
app.setName("Axon");
const execFileAsync = promisify(execFile);

const isMac = process.platform === "darwin";
const isWindows = process.platform === "win32";
// Native filesystem events should be the default on macOS. Polling a whole
// workspace every few hundred milliseconds is too expensive on older Intel
// MacBooks and makes the editor feel slow even when the renderer is idle. The
// escape hatch stays available for debugging unusual watcher failures, but it
// must be an explicit opt-in instead of the normal product path.
const shouldPollWatchers = process.env.AXON_WATCH_USE_POLLING === "1";
function developmentEnvironmentValue(name: string) {
  // Service credentials supplied by the development runner are useful while
  // working on Axon, but a packaged launch must never inherit an older Axon
  // host's private identity from a parent shell. Production therefore ignores
  // AXON_* service overrides and generates a fresh port/token/socket boundary.
  return isDev ? (process.env[name]?.trim() ?? "") : "";
}
function resolveMacAppBundlePath() {
  if (!isMac) return null;

  const appPathParts = process.execPath.split(`${path.sep}Contents${path.sep}`);
  if (appPathParts.length < 2 || !appPathParts[0].endsWith(".app")) {
    return null;
  }

  return appPathParts[0];
}
function isExternalHandlerUrl(href: string) {
  return /^(https?:|mailto:|tel:)/i.test(href);
}
let mainWindow: BrowserWindow | null = null;
let isQuitting = false;
let shutdownComplete = false;
let shutdownPromise: Promise<void> | null = null;
const windowSessionRestore = new Map<number, boolean>();
const pendingCliOpenFolders = new Map<number, string>();
const pendingCliOpenFiles = new Map<number, string>();
const cliReadyRenderers = new Set<number>();
let startupCliOpenFolderPath: string | null = null;
let startupCliOpenFilePath: string | null = null;
// Packaged launches use a process-private high port. A native crash can leave
// axon-core orphaned after its Electron parent disappears; reusing fixed port
// 7777 then connects the next app launch to a Core holding yesterday's secret,
// so every authenticated tree/file request fails and folder selection appears
// to do nothing. A fresh port keeps that stale process isolated. Development
// remains deterministic because the dev runner supplies AXON_CORE_PORT.
const axonCorePort =
  developmentEnvironmentValue("AXON_CORE_PORT") ||
  String(randomInt(20_000, 50_000));
const axonPtyPort =
  developmentEnvironmentValue("AXON_PTY_PORT") ||
  String(Number(axonCorePort) + 1);
// Development supplies one process-scoped token to the independently launched
// Go process. Packaged Axon generates a fresh secret for every app launch and
// passes it only to its child core process and trusted preload bridge.
const axonCoreToken =
  developmentEnvironmentValue("AXON_CORE_TOKEN") ||
  randomBytes(32).toString("hex");
const axonPtyToken =
  developmentEnvironmentValue("AXON_PTY_TOKEN") ||
  randomBytes(32).toString("hex");
const axonPtyControlPath = isDev
  ? null
  : process.platform === "win32"
    ? `\\\\.\\pipe\\axon-pty-${process.pid}-${randomBytes(8).toString("hex")}`
    : path.join(
        app.getPath("temp"),
        `axon-pty-${process.pid}-${randomBytes(8).toString("hex")}.sock`,
      );
const axonPtyLogPath = isDev
  ? ""
  : path.join(app.getPath("logs"), "pty-host.log");
const axonReleaseApiUrl =
  "https://api.github.com/repos/axon-editor/axon/releases/latest";
const axonReleasePageUrl =
  "https://github.com/axon-editor/axon/releases/latest";
const htmlPreviewServers = new Map<number, HtmlPreviewServer>();
const extensionWebviewServers = new Map<number, ExtensionWebviewServer>();
const workspaceCapabilities = new WorkspaceCapabilityRegistry();
registerWorkspaceCapabilityHandlers(workspaceCapabilities);
const localAssetTickets = new LocalAssetTicketRegistry(workspaceCapabilities);
registerLocalAssetTicketHandler(localAssetTickets);
// The extension asset registry is shared with the extension host so a README
// image can be ticketed from the same object the axon://extension route reads.
const extensionAssetTickets = new ExtensionAssetTicketRegistry();
configureExtensionAssetTickets(extensionAssetTickets);
const windowSessionStore = new WindowSessionStore();
registerWindowSessionHandlers(windowSessionStore);
const agentConversationStore = new AgentConversationStore(
  path.join(getAxonStateDirectory(), "sessions"),
);
registerAgentConversationHandlers(agentConversationStore, {
  axonCorePort,
  axonCoreToken,
});
const openWorkspaceRegistry = new OpenWorkspaceRegistry();
openWorkspaceRegistry.registerHandlers();
const { broadcastToRenderers, sendToRenderer, sendMenuCommand } =
  createMainProcessIpc({
    getMainWindow: () => mainWindow,
  });
const settingsWindowController = createSettingsWindow({
  axonDevServerUrl,
  isDev,
  isMac,
  isWindows,
  getAxonIconPath: () => getAxonIconPath(isDev),
  workspaceCapabilities,
});
const terminalWindowController = createTerminalWindowController({
  axonDevServerUrl,
  isDev,
  isMac,
  isWindows,
  getAxonIconPath: () => getAxonIconPath(isDev),
  workspaceCapabilities,
});
const aboutWindowController = createAboutWindow({
  axonDevServerUrl,
  isDev,
  isMac,
  isWindows,
  getAxonIconPath: () => getAxonIconPath(isDev),
});

function allowedLocalProtocolOrigin(origin: string | null) {
  return allowedAssetProtocolOrigin(origin);
}

async function createLocalProtocolResponse(request: Request) {
  return createAssetProtocolResponse(request, (ticket) =>
    localAssetTickets.resolve(ticket),
  );
}
async function deliverPendingAgentResumeRequest() {
  const request = await consumePendingAgentResumeRequest();
  if (request) {
    sendToRenderer("agent:resumeRequest", request);
  }
}
// deliverPendingCliOpenFolder is the best-effort push side of `axon .`.
// macOS can deliver open-file before React has subscribed to IPC, so this send
// is deliberately not the only delivery path. The renderer also pulls the
// pending value through `app:consumeCliOpenFolder` after mount, which closes the
// startup race while keeping already-open windows responsive.
function deliverPendingCliOpenFolder(rendererId: number) {
  if (!cliReadyRenderers.has(rendererId)) return;
  const folderPath = pendingCliOpenFolders.get(rendererId);
  if (!folderPath) return;

  const targetWindow = BrowserWindow.getAllWindows().find(
    (window) => !window.isDestroyed() && window.webContents.id === rendererId,
  );
  if (!targetWindow || targetWindow.webContents.isDestroyed()) return;

  workspaceCapabilities.authorize(rendererId, folderPath, true);
  sendToRenderer("cli:open-folder", folderPath, targetWindow);
}

// consumePendingCliOpenFolder is the reliable pull side of `axon .`. It clears
// the queued path only when the renderer explicitly asks for it, so a folder
// request cannot disappear just because Electron loaded before React effects
// were registered.
function consumePendingCliOpenFolder(rendererId: number) {
  const folderPath = pendingCliOpenFolders.get(rendererId) ?? null;
  pendingCliOpenFolders.delete(rendererId);
  return folderPath;
}

function deliverPendingCliOpenFile(rendererId: number) {
  if (!cliReadyRenderers.has(rendererId)) return;
  const filePath = pendingCliOpenFiles.get(rendererId);
  if (!filePath) return;

  const targetWindow = BrowserWindow.getAllWindows().find(
    (window) => !window.isDestroyed() && window.webContents.id === rendererId,
  );
  if (!targetWindow || targetWindow.webContents.isDestroyed()) return;

  sendToRenderer("cli:open-file", filePath, targetWindow);
}

function consumePendingCliOpenFile(rendererId: number) {
  const filePath = pendingCliOpenFiles.get(rendererId) ?? null;
  pendingCliOpenFiles.delete(rendererId);
  return filePath;
}

function queueCliOpenTarget(
  folderPath: string | null,
  filePath: string | null,
) {
  const resolvedFile = filePath ? path.resolve(filePath) : null;
  const resolvedFolder = folderPath
    ? path.resolve(folderPath)
    : resolvedFile
      ? path.dirname(resolvedFile)
      : null;
  if (!resolvedFolder) return;

  // Before appMain creates its first editor window, the only BrowserWindow is
  // the reusable boot splash. Keep the request for that window instead of
  // creating a second editor beside it. Every later request receives its own
  // managed window and renderer-specific queue entry.
  if (!mainWindow) {
    startupCliOpenFolderPath = resolvedFolder;
    startupCliOpenFilePath = resolvedFile;
    return;
  }

  createManagedWindow({
    restoreSession: false,
    cliOpenFolderPath: resolvedFolder,
    cliOpenFilePath: resolvedFile,
  });
}

function queueCliOpenFolder(filePath: string) {
  queueCliOpenTarget(path.resolve(filePath), null);
}

// Native open-file events and the CLI can point at either a workspace folder
// or a specific file. A file request opens its parent folder as the workspace
// and then asks the renderer to load that file as a tab.
function queueCliOpenPath(filePath: string) {
  const resolvedPath = path.resolve(filePath);
  let isFile = false;
  try {
    isFile = statSync(resolvedPath).isFile();
  } catch {
    isFile = false;
  }
  if (isFile) {
    queueCliOpenTarget(path.dirname(resolvedPath), resolvedPath);
    return;
  }
  queueCliOpenFolder(resolvedPath);
}
async function confirmServiceRestart({
  service,
  displayName,
  reason,
  terminalSessionCount,
  exitCode,
  exitSignal,
}: CoreRestartConfirmation) {
  const terminalImpact =
    terminalSessionCount === null
      ? "Axon could not determine how many terminal sessions are still running."
      : terminalSessionCount === 1
        ? "Restarting will end 1 terminal session and any command running inside it."
        : `Restarting will end ${terminalSessionCount} terminal sessions and any commands running inside them.`;
  const processExit = `${exitCode !== null && exitCode !== undefined ? ` with code ${exitCode}` : exitSignal ? ` after signal ${exitSignal}` : ""}`;
  const detail =
    reason === "crashed"
      ? service === "pty-host"
        ? `${displayName} exited unexpectedly${processExit}. Its terminal processes have already stopped.`
        : `${displayName} exited unexpectedly${processExit}. The isolated PTY host and running terminals were not stopped.`
      : service === "pty-host"
        ? `${displayName} has stopped responding. ${terminalImpact}`
        : `${displayName} has stopped responding. Restarting interrupts in-flight filesystem and AI requests, but the isolated PTY host and running terminals stay alive.`;
  const options = {
    type: "warning" as const,
    title: `${displayName} needs attention`,
    message: `${displayName} ${reason === "crashed" ? "stopped unexpectedly" : "is not responding"}`,
    detail,
    buttons:
      reason === "crashed"
        ? [`Restart ${displayName}`, "Not Now"]
        : ["Keep Waiting", `Restart ${displayName}`],
    defaultId: 0,
    cancelId: reason === "crashed" ? 1 : 0,
    noLink: true,
  };
  const parent = BrowserWindow.getFocusedWindow() ?? mainWindow;
  const result = parent
    ? await dialog.showMessageBox(parent, options)
    : await dialog.showMessageBox(options);
  return reason === "crashed" ? result.response === 0 : result.response === 1;
}

// A missing bundled service is a packaging problem rather than a crash, so the
// restart prompt would only loop. One explicit dialog makes the degraded state
// visible instead of leaving AI and search silently unavailable.
let coreMissingNoticeShown = false;
const showCoreMissingNotice = async () => {
  if (coreMissingNoticeShown) return;
  coreMissingNoticeShown = true;
  await dialog.showMessageBox({
    type: "error",
    title: "Axon Core is missing",
    message: "Axon Core is not included in this build.",
    detail:
      "AI, workspace search, and agent tools are unavailable. Reinstall Axon, or build the core before launching an unpackaged app.",
    buttons: ["OK"],
    noLink: true,
  });
};

const bundledCore = createBundledServiceController({
  isDev,
  service: "core",
  displayName: "Axon Core",
  binaryName: "axon-core",
  port: axonCorePort,
  token: axonCoreToken,
  portEnvironmentVariable: "AXON_CORE_PORT",
  tokenEnvironmentVariable: "AXON_CORE_TOKEN",
  // The core and the terminal CLI share the port, token, and session files, so
  // the service boundary has to carry the same state root the app resolved.
  additionalEnvironment: {
    AXON_STATE_DIR: getAxonStateDirectory(),
  },
  isShuttingDown: () => isQuitting,
  onStatusChange: (status) => {
    broadcastToRenderers("core:status", { status });
    if (status === "missing") void showCoreMissingNotice();
  },
  confirmRestart: confirmServiceRestart,
});
const bundledPtyHost = createBundledServiceController({
  isDev,
  service: "pty-host",
  displayName: "Axon Terminal Host",
  binaryName: "axon-pty-host",
  port: axonPtyPort,
  token: axonPtyToken,
  portEnvironmentVariable: "AXON_PTY_PORT",
  tokenEnvironmentVariable: "AXON_PTY_TOKEN",
  controlSocketPath: axonPtyControlPath,
  controlEnvironmentVariable: "AXON_PTY_CONTROL",
  terminalHealthPath: "/terminal/health",
  preserveProcessOnHealthTimeout: true,
  monitorParentLifetime: !isDev,
  additionalEnvironment: {
    AXON_STATE_DIR: getAxonStateDirectory(),
    ...(isDev
      ? {}
      : {
          AXON_PTY_OWNER_STDIN: "1",
          AXON_PTY_LOG_PATH: axonPtyLogPath,
        }),
  },
  isShuttingDown: () => isQuitting,
  onStatusChange: (status) => broadcastToRenderers("pty:status", { status }),
  confirmRestart: confirmServiceRestart,
});
const taskManager = new TaskManager({
  sendToRenderer,
});
const testManager = new TestManager({
  sendToRenderer,
});
function createFileWatcherManager(
  sendWatcherEvent: (channel: string, payload?: unknown) => void,
) {
  return new FileWatcherManager({
    shouldPollWatchers,
    shouldIgnoreWorkspaceWatchPath,
    sendToRenderer: sendWatcherEvent,
    getGitWatchPaths,
    stopLanguageServersForFolder: async (folderPath) => {
      await stopRelevantLanguageServers(folderPath);
    },
    notifyLanguageServersOfFileChange,
    invalidateWorkspaceIndex,
  });
}

// HtmlPreviewServer only consumes Chokidar option helpers from this instance.
// Actual workspace and Git watcher state belongs to renderer-specific managers.
const watcherOptionSource = createFileWatcherManager(sendToRenderer);
const updateManager = new UpdateManager({
  sendToRenderer: broadcastToRenderers,
  releaseApiUrl: axonReleaseApiUrl,
  releasePageUrl: axonReleasePageUrl,
  isDev,
  isMac,
  isWindows,
  execFileAsync,
  resolveMacAppBundlePath,
  windowsExecutablePath: process.execPath,
});
updateManager.configureAutoUpdater();
registerUpdateHandlers(updateManager);
registerAppHandlers({
  windowSessionRestore,
  isExternalHandlerUrl,
  consumePendingCliOpenFolder,
  consumePendingCliOpenFile,
  isDev,
});
if (process.platform === "darwin") {
  registerFinderSyncHandlers(ipcMain, () => app.getPath("userData"));
}
registerCoreProxyHandlers({
  axonCorePort,
  axonCoreToken,
  axonPtyPort,
  axonPtyToken,
  axonPtyControlPath,
  ensureTerminalHostReady: () => bundledPtyHost.ensureReady(),
  assertWorkspaceRoot: (rendererId, rootPath) =>
    workspaceCapabilities.assertRoot(rendererId, rootPath),
  assertWorkspacePath: (rendererId, candidatePath) =>
    workspaceCapabilities.assertPath(rendererId, candidatePath),
  resolveWorkspaceRoot: (rendererId, candidatePath) =>
    workspaceCapabilities.resolveRootForPath(rendererId, candidatePath),
});
registerDiagnosticsHandlers(workspaceCapabilities);
registerExtensionHandlers(workspaceCapabilities);
registerTerminalHandlers({
  resolveTerminalShell: createTerminalShellResolver({
    axonPtyPort,
    axonPtyToken,
    axonPtyControlPath,
    ensureReady: () => bundledPtyHost.ensureReady(),
  }),
});
registerGitHandlers({
  authorizeWorkspaceRoot: (rendererId, rootPath, persist) =>
    workspaceCapabilities.authorize(rendererId, rootPath, persist),
  authorizeKnownWorkspaceRoot: (rendererId, rootPath) =>
    workspaceCapabilities.authorizeKnown(rendererId, rootPath),
  assertWorkspaceRoot: (rendererId, rootPath) =>
    workspaceCapabilities.assertRoot(rendererId, rootPath),
  assertGitRepositoryRoot: (rendererId, workspaceRoot, repositoryRoot) =>
    workspaceCapabilities.assertGitRepositoryRoot(
      rendererId,
      workspaceRoot,
      repositoryRoot,
    ),
  assertGitRepositoryPath: (
    rendererId,
    workspaceRoot,
    repositoryRoot,
    candidatePath,
  ) =>
    workspaceCapabilities.assertGitRepositoryPath(
      rendererId,
      workspaceRoot,
      repositoryRoot,
      candidatePath,
    ),
  authorizeReadOnlyFile: (rendererId, filePath) =>
    workspaceCapabilities.authorizeReadOnlyFile(rendererId, filePath),
});
setOpenCodeProvidersChangedListener(() => {
  broadcastToRenderers("ai:runtimeChanged");
});
registerAiHandlers({
  axonCorePort,
  axonCoreToken,
  workspaceCapabilities,
  onPlanningChanged: (folderPath) =>
    broadcastToRenderers("planning:changed", { folderPath }),
});
registerLspHandlers(workspaceCapabilities);
registerManagedLanguageToolHandlers(
  new ManagedLanguageToolManager({ sendToRenderer }),
);
registerDebuggerHandlers(new DebuggerAdapterManager());
registerDapHandlers(new DapSessionManager(sendToRenderer));
registerPlanningHandlers(workspaceCapabilities, {
  onPlanningChanged: (folderPath) => broadcastToRenderers("planning:changed", { folderPath }),
});
registerLocalHistoryHandlers(workspaceCapabilities);
registerSettingsHandlers({
  authorizeWorkspaceRoot: (rendererId, rootPath, persist) =>
    workspaceCapabilities.authorize(rendererId, rootPath, persist),
  assertWorkspaceRoot: (rendererId, rootPath) =>
    workspaceCapabilities.assertRoot(rendererId, rootPath),
  authorizeReadOnlyFile: (rendererId, filePath) =>
    workspaceCapabilities.authorizeReadOnlyFile(rendererId, filePath),
  authorizeFile: (rendererId, filePath) =>
    workspaceCapabilities.authorizeFile(rendererId, filePath),
  getActiveLanguageServers: () => getActiveLanguageServerSessions(),
  notifyPythonConfigurationForFolder: (folderPath) => {
    const session = [...getActiveLanguageServerSessions()].find(
      (candidate) =>
        candidate.id === "python" &&
        path.resolve(candidate.folderPath) === path.resolve(folderPath),
    );
    if (session)
      void notifyLanguageServerConfiguration(session, notifyLanguageServer);
  },
  startPythonLanguageServerForFolder: async (folderPath) => {
    await startLanguageServerForLanguage(folderPath, "python");
  },
  openSettingsWindow: settingsWindowController.openSettingsWindow,
  closeSettingsWindow: settingsWindowController.closeSettingsWindow,
  getSettingsWorkspace: settingsWindowController.getSettingsWorkspace,
  broadcastSettingsToEditorWindows:
    settingsWindowController.broadcastSettingsToEditorWindows,
});
const fileWatcherRegistry = registerFileWatcherHandlers(
  (sendWatcherEvent) => createFileWatcherManager(sendWatcherEvent),
  workspaceCapabilities,
  (sender, folderPath) => {
    const targetWindow = BrowserWindow.fromWebContents(sender);
    if (!targetWindow || targetWindow.isDestroyed()) return;
    const resolvedFolderPath = folderPath ? path.resolve(folderPath) : "";
    const folderName = resolvedFolderPath
      ? path.basename(resolvedFolderPath) || resolvedFolderPath
      : "";
    targetWindow.setTitle(folderName ? `Axon - ${folderName}` : "Axon");
  },
);
registerHtmlPreviewHandlers(getHtmlPreviewServer, workspaceCapabilities);
registerExtensionWebviewHandlers(getExtensionWebviewServer);
registerTaskHandlers(taskManager, workspaceCapabilities);
registerTestHandlers(testManager, workspaceCapabilities);

if (!hasSingleInstanceLock) {
  app.quit();
}

function getHtmlPreviewServer(
  rendererId: number,
  sendPreviewEvent: (channel: string, payload?: unknown) => void,
) {
  let server = htmlPreviewServers.get(rendererId);
  if (!server) {
    server = new HtmlPreviewServer({
      buildWatcherOptions: () => watcherOptionSource.buildWatcherOptions(),
      shouldIgnoreWorkspaceWatchPath: (candidatePath: string) =>
        watcherOptionSource.shouldIgnoreWorkspaceWatchPath(candidatePath),
      sendToRenderer: sendPreviewEvent,
    });
    htmlPreviewServers.set(rendererId, server);
  }

  return server;
}

function getExtensionWebviewServer(
  rendererId: number,
  sendPreviewEvent: (channel: string, payload?: unknown) => void,
) {
  let server = extensionWebviewServers.get(rendererId);
  if (!server) {
    server = new ExtensionWebviewServer({ sendToRenderer: sendPreviewEvent });
    extensionWebviewServers.set(rendererId, server);
  }

  return server;
}

function createManagedWindow(
  options: {
    restoreSession?: boolean;
    cliOpenFolderPath?: string | null;
    cliOpenFilePath?: string | null;
  } = {},
) {
  const bootWindow = (
    globalThis as typeof globalThis & {
      takeAxonBootWindow?: () => BrowserWindow | null;
    }
  ).takeAxonBootWindow?.();
  const createdWindow = createWindow(
    {
      axonDevServerUrl,
      isDev,
      isMac,
      isWindows,
      getAxonIconPath: () => getAxonIconPath(isDev),
      shouldBlockBrowserShortcut,
      sendMenuCommand,
      createNewWindow: () => {
        createManagedWindow({ restoreSession: false });
      },
      openAboutWindow: aboutWindowController.openAboutWindow,
    },
    {
      ...options,
      existingWindow: bootWindow,
    },
  );

  mainWindow = createdWindow.window;
  const createdWebContentsId = createdWindow.window.webContents.id;
  windowSessionRestore.set(createdWebContentsId, createdWindow.restoreSession);
  windowSessionStore.assignRenderer(
    createdWebContentsId,
    createdWindow.restoreSession,
  );
  if (options.cliOpenFolderPath) {
    pendingCliOpenFolders.set(createdWebContentsId, options.cliOpenFolderPath);
  }
  if (options.cliOpenFilePath) {
    pendingCliOpenFiles.set(createdWebContentsId, options.cliOpenFilePath);
  }

  if (!bootWindow) {
    const closeBootSplash = () => {
      (
        globalThis as typeof globalThis & {
          closeAxonBootSplash?: () => void;
        }
      ).closeAxonBootSplash?.();
    };
    // The fallback native boot splash is only closed here when appMain did not
    // receive a reusable boot window. In the normal path the boot splash is the
    // same BrowserWindow that becomes the editor, so closing it would close the
    // app. Keeping this guard lets older boot paths fail closed without
    // reintroducing the duplicate-window launch.
    createdWindow.window.once("ready-to-show", closeBootSplash);
    createdWindow.window.webContents.once("did-finish-load", closeBootSplash);
  }
  createdWindow.window.webContents.once("did-finish-load", () => {
    cliReadyRenderers.add(createdWebContentsId);
    deliverPendingCliOpenFolder(createdWebContentsId);
    deliverPendingCliOpenFile(createdWebContentsId);
  });

  createdWindow.window.on("closed", () => {
    // I capture the webContents id before registering this handler because
    // Electron destroys the BrowserWindow and its webContents before `closed`
    // listeners finish. Reading `window.webContents.id` here can throw
    // "Object has been destroyed" during native quit, which turns a normal app
    // shutdown into a scary main-process crash dialog.
    windowSessionRestore.delete(createdWebContentsId);
    pendingCliOpenFolders.delete(createdWebContentsId);
    pendingCliOpenFiles.delete(createdWebContentsId);
    cliReadyRenderers.delete(createdWebContentsId);
    workspaceCapabilities.releaseRenderer(createdWebContentsId);
    commandSessionAllowlist.releaseRenderer(createdWebContentsId);
    terminalWindowController.ownerClosed(createdWebContentsId);
    localAssetTickets.releaseRenderer(createdWebContentsId);
    extensionAssetTickets.releaseRenderer(createdWebContentsId);
    windowSessionStore.releaseRenderer(createdWebContentsId);
    const previewServer = htmlPreviewServers.get(createdWebContentsId);
    htmlPreviewServers.delete(createdWebContentsId);
    if (previewServer) void previewServer.close();
    const extensionWebviewServer =
      extensionWebviewServers.get(createdWebContentsId);
    extensionWebviewServers.delete(createdWebContentsId);
    if (extensionWebviewServer) void extensionWebviewServer.close();
    openWorkspaceRegistry.release(createdWebContentsId);
    if (mainWindow === createdWindow.window) {
      mainWindow =
        BrowserWindow.getAllWindows().find((window) => !window.isDestroyed()) ??
        null;
    }
  });

  Menu.setApplicationMenu(Menu.buildFromTemplate(createdWindow.menu));
  if (!isMac) {
    // Windows and Linux use Axon's renderer-owned titlebar menu instead of the
    // native File/Edit/View strip. I keep the application menu installed so
    // Electron still owns accelerators such as Cmd/Ctrl+O and Cmd/Ctrl+S, then
    // hide the window menu bar to avoid competing with the custom chrome.
    createdWindow.window.setMenuBarVisibility(false);
    createdWindow.window.setAutoHideMenuBar(true);
  }
  return createdWindow;
}

function shouldBlockBrowserShortcut(input: {
  key: string;
  control: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
}) {
  const key = input.key.toLowerCase();
  const commandOrControl = input.meta || input.control;

  // Packaged Axon should behave like an editor, not like a browser tab. The
  // default Electron View menu exposes reload and DevTools shortcuts that can
  // wipe renderer state or expose internals. I block those browser-level
  // shortcuts in the main process so they never reach Chromium, while leaving
  // Axon-owned shortcuts like plain F12 available to the renderer.
  if (key === "f5") return true;
  if (commandOrControl && key === "r") return true;
  if (commandOrControl && input.shift && key === "r") return true;
  if (commandOrControl && input.alt && key === "i") return true;
  if (commandOrControl && input.shift && key === "i") return true;

  return false;
}

registerSpotifyProtocolClient();
registerSpotifyOpenUrlHandler({ sendToRenderer: broadcastToRenderers });

app.on("second-instance", async (_event, argv) => {
  await handleSpotifySecondInstanceArg(argv, {
    sendToRenderer: broadcastToRenderers,
  });

  const cliOpenFilePath = findCliOpenFileArgument(argv);
  const cliOpenFolderPath = findCliOpenFolderArgument(argv);
  if (cliOpenFilePath || cliOpenFolderPath) {
    queueCliOpenTarget(cliOpenFolderPath, cliOpenFilePath);
    void deliverPendingAgentResumeRequest();
    return;
  }

  if (!isDev) {
    createManagedWindow({ restoreSession: false });
    void deliverPendingAgentResumeRequest();
    return;
  }

  const existingWindow = BrowserWindow.getAllWindows()[0];
  if (existingWindow) {
    if (existingWindow.isMinimized()) existingWindow.restore();
    existingWindow.focus();
  }

  void deliverPendingAgentResumeRequest();
});

type AxonBootGlobals = typeof globalThis & {
  queueAxonNativeOpenPath?: (filePath: string) => void;
  takePendingAxonNativeOpenPaths?: () => string[];
};
const bootGlobals = globalThis as AxonBootGlobals;
bootGlobals.queueAxonNativeOpenPath = queueCliOpenPath;
for (const filePath of bootGlobals.takePendingAxonNativeOpenPaths?.() ?? []) {
  queueCliOpenPath(filePath);
}

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;

  if (hasCliOpenArgument(process.argv)) {
    queueCliOpenTarget(
      findCliOpenFolderArgument(process.argv),
      findCliOpenFileArgument(process.argv),
    );
  }

  protocol.handle("axon", async (request) => {
    const requestUrl = new URL(request.url);

    const spotifyResponse = await handleSpotifyProtocolRequest(requestUrl, {
      sendToRenderer: broadcastToRenderers,
    });
    if (spotifyResponse) return spotifyResponse;

    if (requestUrl.hostname === "local") {
      if (request.method === "OPTIONS") {
        const origin = request.headers.get("Origin");
        if (!allowedLocalProtocolOrigin(origin)) {
          return new Response("Origin is not allowed.", { status: 403 });
        }
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": origin ?? "null",
            "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
          },
        });
      }
      return createLocalProtocolResponse(request);
    }

    if (requestUrl.hostname === "extension") {
      return createExtensionAssetProtocolResponse(
        request,
        extensionAssetTickets,
      );
    }

    return new Response("Unknown Axon protocol route.", { status: 404 });
  });

  // Cold start should show the editor shell first, then let backend readiness
  // catch up in the background. Waiting for axon-core before creating the
  // BrowserWindow makes a normal packaged launch feel like Electron is stuck,
  // even though the renderer can already restore chrome, tabs, and the last
  // workspace while core finishes binding its local port.
  const bundledServicesReady = Promise.all([
    bundledCore.start(),
    bundledPtyHost.start(),
  ]);
  // A cold `axon .` launch can queue an open-file request before the app is
  // ready. In that case restoring the previous session first is actively wrong:
  // the old workspace can become visible and persisted before the renderer
  // consumes the CLI folder. Starting this window without restore makes the CLI
  // path the only workspace owner for that launch.
  const cliOpenFolderPath = startupCliOpenFolderPath;
  const cliOpenFilePath = startupCliOpenFilePath;
  startupCliOpenFolderPath = null;
  startupCliOpenFilePath = null;
  createManagedWindow({
    restoreSession: cliOpenFolderPath ? false : true,
    cliOpenFolderPath,
    cliOpenFilePath,
  });
  void bundledServicesReady.then(() => {
    bundledCore.startWatchdog();
    bundledPtyHost.startWatchdog();
    void warmUpAiRuntime({ axonCorePort, axonCoreToken });
  });

  // Prefer Axon's bundled Spotify app client_id. It is public PKCE metadata,
  // not a client secret, and lets users connect without creating their own
  // Spotify developer app. Local development can still fall back to settings
  // when the build-time value is intentionally empty.
  const appSettings = await readSettingsFromDisk("");
  const spotifyClientId =
    AXON_SPOTIFY_CLIENT_ID || appSettings?.spotify?.clientId || "";
  if (spotifyClientId) setClientId(spotifyClientId);
  registerSpotifyHandlers();
});

app.on("activate", () => {
  if (isQuitting) return;

  const hasLiveWindow = BrowserWindow.getAllWindows().some(
    (window) => !window.isDestroyed(),
  );
  if (!hasLiveWindow) {
    // macOS sends activate when the Dock icon is clicked after all windows are
    // closed. That should open a blank session, not silently restore the last
    // workspace or reopen during a quit/update teardown. Session restore stays
    // reserved for the normal cold app launch path above.
    createManagedWindow({ restoreSession: false });
  }

  void deliverPendingAgentResumeRequest();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", (event) => {
  if (shutdownComplete) return;

  // Electron does not await a Promise returned by an event listener. I hold the
  // first quit request here and issue a second one only after owned services and
  // resources settle, otherwise their children can survive the Electron parent
  // with a stream port still open but an unusable terminal control socket.
  event.preventDefault();
  if (shutdownPromise) return;

  isQuitting = true;
  taskManager.stopAll();
  testManager.stopAll();
  bundledCore.stopWatchdog();
  bundledPtyHost.stopWatchdog();
  shutdownPromise = (async () => {
    const serviceResults = await Promise.allSettled([
      stopAllLanguageServers(),
      stopOpenCodeServer(),
      bundledCore.stop(),
      bundledPtyHost.stop(),
    ]);
    const resourceResults = await Promise.allSettled([
      fileWatcherRegistry.closeAll(),
      ...[...htmlPreviewServers.values()].map((server) => server.close()),
      ...[...extensionWebviewServers.values()].map((server) => server.close()),
    ]);
    htmlPreviewServers.clear();
    extensionWebviewServers.clear();
    for (const result of [...serviceResults, ...resourceResults]) {
      if (result.status === "rejected") {
        console.error("Axon shutdown cleanup failed:", result.reason);
      }
    }
  })().finally(() => {
    shutdownComplete = true;
    app.quit();
  });
});
