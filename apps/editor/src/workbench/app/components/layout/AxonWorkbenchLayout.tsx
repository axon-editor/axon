/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as React from "react";
import Sidebar from "../../../../renderer/features/sidebar";
import EditorPane from "../../../../renderer/features/editor/components/panes/EditorPane";
import EditorToolbar from "../../../../renderer/features/editor/components/toolbar/EditorToolbar";
import { AXON_COMMANDS } from "../../../../shared/commands/commands";
import { type ThemeId } from "../../../../shared/core/settings";
import AppMenuButton from "../../chrome/AppMenuButton";
import {
    closePane,
    moveTabBetweenPanes,
    moveTabToNextPane,
    moveTabToSplit,
    openFileInPane,
    removePathFromLayout,
    reorderTabsInPane,
    replacePathInLayout,
    setDirtyInPane,
    setPinnedInPane,
    setSplitSizes,
    splitPane,
    toggleMaximizedPane,
} from "../../../../renderer/features/editor/lib/layout/manager/layoutManager";
import { activatePane } from "../../../../renderer/features/editor/lib/layout/navigation/paneActivation";
import { clearPaneEditorViewStates } from "../../../../renderer/features/editor/lib/buffer/viewState/editorViewState";
import { getFileBackedTabPath } from "../../../../renderer/features/editor/lib/layout/navigation/tabIdentity";
import { detectLanguage } from "../../../../renderer/features/editor/lib/buffer/loading/monacoModels";
import { fontStack } from "../../../../renderer/shared/lib/fonts/fonts";
import WorkbenchOverlays from "../overlays/WorkbenchOverlays";
import WorkbenchStatusBar from "../status/WorkbenchStatusBar";
import WorkspaceSafetyOverlays from "../overlays/WorkspaceSafetyOverlays";
import ToastOverlayHost from "../overlays/ToastOverlayHost";
import ZenCommandLine from "../zen/ZenCommandLine";
import { useZenTransition } from "../../lib/ui/useZenTransition";
import { openGitCommitDiff } from "@axon-builtin-git/git/lib/gitGraphTab";
import { runAgentUiTool } from "@axon-builtin-agent/lib/actions/agentToolActions";
import { useAgentApiHost } from "@axon-editor/workbench/contrib/agent/host/useAgentApiHost";
import { useWorkspaceApiHost } from "@axon-editor/workbench/contrib/workspace/api/host/useWorkspaceApiHost";
import { useGitApiHost } from "@axon-editor/workbench/contrib/git/api/host/useGitApiHost";
import { useSettingsApiHost } from "@axon-editor/workbench/contrib/settings/api/host/useSettingsApiHost";
import { useTasksApiHost } from "@axon-editor/workbench/contrib/tasks/api/host/useTasksApiHost";
import { useTestingApiHost } from "@axon-editor/workbench/contrib/testing/api/host/useTestingApiHost";
import { useDebugApiHost } from "@axon-editor/workbench/contrib/debug/api/host/useDebugApiHost";
import { useLanguagesApiHost } from "@axon-editor/workbench/contrib/languages/api/host/useLanguagesApiHost";
import { useWebviewApiHost } from "@axon-editor/workbench/contrib/webview/api/host/useWebviewApiHost";
import { useOutputApiHost } from "@axon-editor/workbench/contrib/output/api/host/useOutputApiHost";
import { type AiUiState } from "@axon-editor/shared/ai/ai";
import type { AxonWorkbenchLayoutProps } from "../../AxonAppView";

// Matches the fade duration of .axon-zen-chrome in App.css so chrome unmounts
// exactly when its cross-fade finishes.
const ZEN_CHROME_TRANSITION_MS = 200;

const Terminal = React.lazy(() => import("@axon-builtin-terminal/Terminal"));
const AxonAgentSidebar = React.lazy(
    () =>
        import("@axon-builtin-agent/sidebar/root/components/AxonAgentSidebar"),
);
const SpotifyFloatingPlayer = React.lazy(
    () => import("@axon-builtin-spotify/player/SpotifyFloatingPlayer"),
);

// Matches the sidebar header's pl-20. The mac traffic lights sit at x:14 and
// span roughly 66px, so 80px clears them with room to spare. Anything smaller
// and the last light kisses the label again.
const MAC_TRAFFIC_LIGHT_INSET_PX = 80;
// Windows draws its caption overlay (min/max/close, ~138px wide) over the
// top-right of the renderer. 150 keeps the terminal header buttons clear of it
// and matches the zen-mode end inset.
const WINDOWS_CAPTION_INSET_PX = 150;

const AxonWorkbenchLayout = (props: AxonWorkbenchLayoutProps) => {
    const {
        activeFileContent,
        activePane,
        activeRootId,
        agentActionRequest,
        agentResumeRequest,
        agentResumeRequested,
        agentSidebarOpen,
        appThemeCssVariables,
        appendOutput,
        availableFonts,
        bottomPanelOpen,
        bottomPanelTab,
        canGoBack,
        canGoForward,
        deletedFiles,
        diagnostics,
        extensionState,
        folderPath,
        folderPickerIntent,
        gitStatus,
        handleApplyAgentEdit,
        handleFileSelect,
        handleFolderChange,
        handleNewFile,
        handleOpenFolder,
        handleOpenExtensionWebview,
        handleOpenHtmlPreview,
        handleOpenSettingsTab,
        handleOpenNavigationTarget,
        onVimModeChange,
        handleOpenPathInTerminal,
        handleOpenTabInTerminal,
        handleRefresh,
        handleRunWorkspaceTask,
        handleSettingsPreview,
        handleSettingsSave,
        handleSplit,
        handleSwitchWorkspaceRoot,
        layout,
        language,
        loading,
        navigationTarget,
        outputEntries,
        platform,
        refreshGitStatus,
        requestCloseTab,
        runCommand,
        settings,
        settingsHydrated,
        sidebarCollapsed,
        sidebarView,
        sidebarWidth,
        spotifyActions,
        spotifyPlayerOpen,
        spotifyState,
        terminalCreateNonce,
        terminalCreateWorkingDirectory,
        terminalColors,
        terminalOpen,
        themeSyntax,
        themeTokens,
        tree,
        updateInfo,
        updateInstallState,
        windowFullScreen,
        workspaceRoots,
        workspaceContext,
        workspaceTrusted,
        zenMode,
        setAgentSidebarOpen,
        setBottomPanelOpen,
        setBottomPanelTab,
        setDiffFilePath,
        setDiffOpen,
        setFolderPickerIntent,
        setLanguage,
        setLanguageToolsOpen,
        setLayout,
        setSidebarCollapsed,
        setSidebarView,
        setSidebarWidth,
        setSourceControlOpen,
        setSpotifyPlayerOpen,
        setTaskRunnerOpen,
        setTerminalOpen,
        setTestExplorerOpen,
        setDebuggerOpen,
        setUpdateModalOpen,
        setWorkspaceTrustNonce,
        setCursorInfo,
    } = props;
    const {
        agentSidebarWidth,
        agentContribution,
        setAgentSidebarWidth,
        spotifyContribution,
        terminalContribution,
        welcomeThemeItems,
    } = props;
    const mainSidebarSide =
        sidebarView === "planning"
            ? settings.planning.sidebarSide
            : settings.editor.sidebarSide === "right"
              ? "right"
              : "left";
    const { zenActive, chromeMounted } = useZenTransition(
        zenMode,
        ZEN_CHROME_TRANSITION_MS,
    );
    // The traffic lights sit over the tab rail in zen, so they leave with the
    // rest of the chrome and return once the workbench has expanded again.
    // zenActive, not zenMode, keeps them hidden through the exit timing so they
    // never sit over the full-bleed rail.
    React.useEffect(() => {
        if (platform !== "darwin") return;
        void window.axon.setWindowButtonVisibility(!zenActive);
    }, [platform, zenActive]);

    // A renderer reload or window teardown should not leave the next session
    // without its native window controls.
    React.useEffect(() => {
        if (platform !== "darwin") return;
        return () => {
            void window.axon.setWindowButtonVisibility(true);
        };
    }, [platform]);
    // The zoomed terminal paints over the editor column while its own surface
    // stays translucent in glass mode, so the toolbar underneath has to leave the
    // top strip to it instead of showing through as a second row of icons.
    const [terminalZoomed, setTerminalZoomed] = React.useState(false);
    const [sidebarRevealRequest, setSidebarRevealRequest] =
        React.useState<{ path: string; nonce: number } | null>(null);
    const handleRevealInSidebar = React.useCallback(
        (path: string) => {
            setSidebarView("files");
            setSidebarCollapsed(false);
            setSidebarRevealRequest({ path, nonce: Date.now() });
        },
        [setSidebarCollapsed, setSidebarView],
    );
    // Zen entry must land on a clean canvas: panels, terminals and the agent
    // sidebar drop away with the rest of the chrome and can be summoned back one
    // keystroke at a time. The sidebar collapses (not unmounts, that would break
    // Cmd+B) but everything is remembered and restored on the way out so zen never
    // permanently reshapes the layout it found.
    const wasZen = React.useRef(zenMode);
    const preZenStateRef = React.useRef<{
        sidebarCollapsed: boolean;
        terminalOpen: boolean;
        bottomPanelOpen: boolean;
        agentSidebarOpen: boolean;
    } | null>(null);
    React.useEffect(() => {
        if (zenMode && !wasZen.current) {
            preZenStateRef.current = {
                sidebarCollapsed,
                terminalOpen,
                bottomPanelOpen,
                agentSidebarOpen,
            };
            setTerminalOpen(false);
            setBottomPanelOpen(false);
            setAgentSidebarOpen(false);
            setSidebarCollapsed(true);
        } else if (!zenMode && wasZen.current) {
            const previous = preZenStateRef.current;
            if (previous) {
                setSidebarCollapsed(previous.sidebarCollapsed);
                setTerminalOpen(previous.terminalOpen);
                setBottomPanelOpen(previous.bottomPanelOpen);
                setAgentSidebarOpen(previous.agentSidebarOpen);
                preZenStateRef.current = null;
            }
        }
        wasZen.current = zenMode;
    }, [
        agentSidebarOpen,
        bottomPanelOpen,
        setAgentSidebarOpen,
        setBottomPanelOpen,
        setSidebarCollapsed,
        setTerminalOpen,
        sidebarCollapsed,
        terminalOpen,
        zenMode,
    ]);
    const shouldShowAgentSidebar =
        settings.ai.enabled && agentSidebarOpen && !!agentContribution;
    useAgentApiHost({
        folderPath,
        setAgentSidebarOpen,
    });
    useWorkspaceApiHost({
        activeRootId,
        folderPath,
        workspaceRoots,
        workspaceTrusted,
    });
    const canShowSpotify = !!spotifyContribution;
    // Virtual tabs such as the Planning board have axon:// paths that the main
    // process workspace guard rejects. The agent only understands real files, so
    // resolve preview tabs to their backing file and drop generated tabs.
    const agentActiveFilePath = getFileBackedTabPath(
        activePane?.activeFile ?? null,
    );
    useGitApiHost({
        activeFilePath: agentActiveFilePath,
        folderPath,
        handleFileSelect,
        refreshGitStatus,
        setDiffFilePath,
        setDiffOpen,
        setSidebarCollapsed,
        setSidebarView,
        setSourceControlOpen,
        workspaceRoots,
        workspaceTrusted,
    });
    useSettingsApiHost({
        folderPath,
        handleOpenSettingsTab,
        handleSettingsPreview,
        workspaceRoots,
        workspaceTrusted,
    });
    useTasksApiHost({
        folderPath,
        handleRunWorkspaceTask,
        setTaskRunnerOpen,
        workspaceRoots,
        workspaceTrusted,
    });
    useTestingApiHost({
        folderPath,
        setTestExplorerOpen,
        workspaceRoots,
        workspaceTrusted,
    });
    useDebugApiHost({
        folderPath,
        setDebuggerOpen,
        workspaceRoots,
        workspaceTrusted,
    });
    useLanguagesApiHost({
        folderPath,
        setLanguageToolsOpen,
        workspaceRoots,
        workspaceTrusted,
    });
    useWebviewApiHost({ handleOpenExtensionWebview });
    useOutputApiHost({
        appendOutput,
        outputEntries,
        setBottomPanelOpen,
        setBottomPanelTab,
        setTerminalOpen,
    });
    const agentOpenFilePaths = Array.from(
        new Set(
            layout.panes
                .flatMap((pane) => pane.openTabs)
                .map((tabPath) => getFileBackedTabPath(tabPath))
                .filter((tabPath): tabPath is string => tabPath !== null),
        ),
    );
    // The agent needs a picture of the current workbench to decide which UI
    // action makes sense, and the renderer is where that state actually lives.
    const agentUiState: AiUiState = {
        sidebarCollapsed,
        agentSidebarOpen,
        terminalOpen,
        bottomPanelOpen,
        bottomPanelTab,
        zenMode,
        activeFilePath: agentActiveFilePath,
        openFilePaths: agentOpenFilePaths,
    };
    const closeAgentFileTab = (path: string) => {
        const pane = layout.panes.find((candidate) =>
            candidate.openTabs.includes(path),
        );
        if (!pane) return false;
        void requestCloseTab(pane.id, path);
        return true;
    };
    const handleAgentFileWritten = React.useCallback(
        (filePath: string) => {
            handleFileSelect(filePath);
            void handleRefresh();
        },
        [handleFileSelect, handleRefresh],
    );
    const handleAgentDirectoryCreated = React.useCallback(() => {
        void handleRefresh();
    }, [handleRefresh]);
    const runAgentAction = (name: string, args: Record<string, unknown>) =>
        runAgentUiTool(
            {
                folderPath,
                runCommand,
                openFile: handleFileSelect,
                closeFile: closeAgentFileTab,
            },
            name,
            args,
        );
    const agentSidebarNode = shouldShowAgentSidebar && (
        <React.Suspense fallback={null}>
            <AxonAgentSidebar
                activeFileContent={activeFileContent}
                activeFileLanguage={
                    agentActiveFilePath
                        ? detectLanguage(agentActiveFilePath)
                        : "plaintext"
                }
                activeFilePath={agentActiveFilePath}
                diagnostics={diagnostics}
                folderPath={folderPath}
                gitChanges={gitStatus?.changes ?? []}
                initialAction={agentActionRequest}
                resumeConversationId={
                    agentResumeRequest?.conversationId ?? null
                }
                resumeRequested={agentResumeRequested}
                side="right"
                width={agentSidebarWidth}
                uiState={agentUiState}
                workspaceContext={workspaceContext}
                onAgentDirectoryCreated={handleAgentDirectoryCreated}
                onAgentFileWritten={handleAgentFileWritten}
                onApplyEdit={handleApplyAgentEdit}
                onClose={() => setAgentSidebarOpen(false)}
                onOpenFile={handleFileSelect}
                onRunAgentAction={runAgentAction}
                onWidthChange={setAgentSidebarWidth}
            />
        </React.Suspense>
    );
    const mainSidebarOrder = mainSidebarSide === "right" ? 3 : 1;
    const editorOrder = 2;
    const agentSidebarOrder = 4;
    const reserveMacTrafficLightSpace =
        platform === "darwin" && !windowFullScreen;
    const zenNativeControlInset = zenActive
        ? {
              start: 0,
              end: platform === "win32" ? WINDOWS_CAPTION_INSET_PX : 0,
          }
        : undefined;
    // A zoomed terminal stretches to the window's top strip, so its header only
    // collides with the native controls when the editor column is the outermost
    // element: sidebar collapsed (it unmounts instead of shrinking) or parked on
    // the right. Docked panels never need this because their header sits at the
    // bottom of the column, and zen mode hides the terminal outright. The end
    // inset mirrors the same logic for the Windows caption overlay on the right
    // edge, where the agent sidebar or a right-side main sidebar would cover it.
    const terminalNativeControlInset = {
        start:
            reserveMacTrafficLightSpace &&
            (sidebarCollapsed || mainSidebarSide === "right")
                ? MAC_TRAFFIC_LIGHT_INSET_PX
                : 0,
        end:
            platform === "win32" &&
            mainSidebarSide !== "right" &&
            !shouldShowAgentSidebar
                ? WINDOWS_CAPTION_INSET_PX
                : 0,
    };
    const uiFontFamily = fontStack(
        settings.editor.uiFontFamily,
        "system-ui, sans-serif",
    );

    return (
        <div
            className={`axon-app-root relative flex h-full w-full flex-col overflow-hidden${zenActive ? " axon-zen-mode" : ""}${zenMode ? " axon-zen-layout" : ""}${settings.editor.occurrenceHighlightOutlinesEnabled === true ? "" : " axon-code-area-fill-occurrences"}`}
            style={
                {
                    ...appThemeCssVariables,
                    "--axon-ui-font-family": uiFontFamily,
                    background: "var(--axon-background)",
                    fontFamily: uiFontFamily,
                    fontWeight: settings.editor.fontWeight,
                    letterSpacing: 0,
                } as React.CSSProperties
            }
        >
            <div className="flex flex-1 overflow-hidden">
                <div
                    className={`${chromeMounted && sidebarCollapsed ? "axon-zen-chrome" : ""} axon-sidebar-region flex shrink-0 overflow-hidden`}
                    style={{
                        order: mainSidebarOrder,
                        width: sidebarCollapsed ? 0 : sidebarWidth,
                    }}
                >
                    <Sidebar
                        tree={tree}
                        folderPath={folderPath}
                        workspaceRoots={workspaceRoots}
                        activeRootId={activeRootId}
                        activeFile={activePane?.activeFile ?? null}
                        onFileSelect={handleFileSelect}
                        onOpenFolder={handleOpenFolder}
                        onFolderChange={handleFolderChange}
                        onSwitchWorkspaceRoot={handleSwitchWorkspaceRoot}
                        onRefresh={handleRefresh}
                        loading={loading}
                        collapsed={sidebarCollapsed}
                        width={sidebarWidth}
                        onWidthChange={setSidebarWidth}
                        view={sidebarView}
                        planningEnabled={
                            settings.planning.enabled &&
                            settings.planning.showInSidebar
                        }
                        rememberExpandedFolders={
                            settings.editor.rememberExpandedFolders
                        }
                        revealRequest={sidebarRevealRequest}
                        onOpenGitHistoryFile={(commit, file, diff) => {
                            openGitCommitDiff({ commit, file, diff });
                        }}
                        onSplitFile={(filePath) =>
                            handleSplit("right", filePath)
                        }
                        onOpenInTerminal={handleOpenPathInTerminal}
                        onOpenHtmlPreview={handleOpenHtmlPreview}
                        onEntryDeleted={(path) =>
                            setLayout((prev) =>
                                removePathFromLayout(prev, path),
                            )
                        }
                        onEntryMoved={(oldPath, newPath) =>
                            setLayout((prev) =>
                                replacePathInLayout(prev, oldPath, newPath),
                            )
                        }
                        onEntryRenamed={(oldPath, newPath) =>
                            setLayout((prev) =>
                                replacePathInLayout(prev, oldPath, newPath),
                            )
                        }
                        gitChanges={gitStatus?.changes ?? []}
                        ignoredPaths={gitStatus?.ignoredPaths ?? []}
                        folderPickerIntent={folderPickerIntent}
                        onOpenFolderPicker={() =>
                            setFolderPickerIntent("folder")
                        }
                        onCloseFolderPicker={() => setFolderPickerIntent(null)}
                        reserveMacTrafficLightSpace={
                            reserveMacTrafficLightSpace
                        }
                        enableSpotify={canShowSpotify}
                        spotifyState={spotifyState}
                        spotifyActions={spotifyActions}
                        playerOpen={spotifyPlayerOpen}
                        onTogglePlayer={() =>
                            setSpotifyPlayerOpen((p: boolean) => !p)
                        }
                        onWorkspaceTrustChanged={() =>
                            setWorkspaceTrustNonce((nonce: number) => nonce + 1)
                        }
                    />
                </div>

                <div
                    className={`relative flex flex-col flex-1 overflow-hidden ${
                        terminalZoomed
                            ? "axon-layout-editor--terminal-zoomed"
                            : ""
                    }`}
                    style={{ order: editorOrder }}
                >
                    <div className="axon-editor-surface relative flex min-h-0 flex-1 flex-col overflow-hidden">
                        {chromeMounted && (
                            <div
                                className="axon-editor-chrome axon-zen-chrome flex items-center border-b pr-1"
                                style={
                                    {
                                        background:
                                            "var(--axon-toolbar-background)",
                                        borderColor: "var(--axon-panel-border)",
                                        WebkitAppRegion: "drag",
                                    } as React.CSSProperties
                                }
                            >
                                {platform !== "darwin" && (
                                    <AppMenuButton
                                        autoSaveEnabled={
                                            settings.editor.autoSave
                                        }
                                        hasWorkspace={!!folderPath}
                                        onCommand={runCommand}
                                    />
                                )}
                                <div className="flex min-w-0 flex-1 overflow-hidden" />
                                <div
                                    style={
                                        {
                                            WebkitAppRegion: "no-drag",
                                        } as React.CSSProperties
                                    }
                                >
                                    <EditorToolbar
                                        onGoBack={() =>
                                            runCommand(AXON_COMMANDS.GO_BACK)
                                        }
                                        onGoForward={() =>
                                            runCommand(AXON_COMMANDS.GO_FORWARD)
                                        }
                                        onNewFile={() =>
                                            runCommand(AXON_COMMANDS.NEW_FILE)
                                        }
                                        onOpenFile={() =>
                                            runCommand(
                                                AXON_COMMANDS.OPEN_COMMAND_PALETTE,
                                            )
                                        }
                                        onDiff={() =>
                                            runCommand(
                                                AXON_COMMANDS.OPEN_DIFF_VIEW,
                                            )
                                        }
                                        onNewTerminal={() =>
                                            runCommand(
                                                AXON_COMMANDS.NEW_TERMINAL,
                                            )
                                        }
                                        onSplit={handleSplit}
                                        onZenMode={() =>
                                            runCommand(
                                                AXON_COMMANDS.TOGGLE_ZEN_MODE,
                                            )
                                        }
                                        onSettings={() =>
                                            runCommand(
                                                AXON_COMMANDS.OPEN_SETTINGS,
                                            )
                                        }
                                        onExtensions={() =>
                                            runCommand(
                                                AXON_COMMANDS.OPEN_EXTENSIONS,
                                            )
                                        }
                                        onAbout={() => {
                                            void window.axon.openAboutWindow?.();
                                        }}
                                        updateInfo={updateInfo}
                                        updateInstallState={updateInstallState}
                                        onOpenUpdate={() =>
                                            setUpdateModalOpen(true)
                                        }
                                        isZenMode={zenMode}
                                        hasWorkspace={!!folderPath}
                                        hasActiveFile={!!activePane?.activeFile}
                                        canCompareActiveFile={
                                            !!getFileBackedTabPath(
                                                activePane?.activeFile ?? null,
                                            )
                                        }
                                        canGoBack={canGoBack}
                                        canGoForward={canGoForward}
                                    />
                                </div>
                                {platform === "win32" && (
                                    <div
                                        className="w-[138px] shrink-0"
                                        aria-hidden="true"
                                    />
                                )}
                            </div>
                        )}

                        {settingsHydrated ? (
                            <EditorPane
                                layout={layout}
                                language={language}
                                availableFonts={availableFonts}
                                extensionState={extensionState}
                                settings={settings}
                                folderPath={folderPath}
                                onActivatePane={(id) =>
                                    setLayout((prev) => activatePane(prev, id))
                                }
                                onSelectFile={(paneId, f) =>
                                    setLayout((prev) =>
                                        openFileInPane(prev, paneId, f),
                                    )
                                }
                                onCloseTab={(paneId, f) =>
                                    void requestCloseTab(paneId, f)
                                }
                                onPinTab={(paneId, f, pinned) =>
                                    setLayout((prev) =>
                                        setPinnedInPane(
                                            prev,
                                            paneId,
                                            f,
                                            pinned,
                                        ),
                                    )
                                }
                                onReorderTabs={(paneId, tabs) =>
                                    setLayout((prev) =>
                                        reorderTabsInPane(prev, paneId, tabs),
                                    )
                                }
                                onDirtyChange={(paneId, f, d) =>
                                    setLayout((prev) =>
                                        setDirtyInPane(prev, paneId, f, d),
                                    )
                                }
                                onCursorChange={(line, col) =>
                                    setCursorInfo({ line, col })
                                }
                                onLanguageChange={setLanguage}
                                onVimModeChange={onVimModeChange}
                                onMoveTabBetweenPanes={(f, src, tgt) =>
                                    setLayout((prev) =>
                                        moveTabBetweenPanes(prev, src, tgt, f),
                                    )
                                }
                                onClosePane={(paneId) => {
                                    // Drop per-pane viewport snapshots once the pane leaves the
                                    // layout. The file fallback remains so reopening the same
                                    // file in another pane still restores the last position.
                                    clearPaneEditorViewStates(paneId);
                                    setLayout((prev) =>
                                        closePane(prev, paneId),
                                    );
                                }}
                                onResizeSplit={(splitId, sizes) =>
                                    setLayout((prev) =>
                                        setSplitSizes(prev, splitId, sizes),
                                    )
                                }
                                onMoveTabToSplit={(
                                    filePath,
                                    sourcePaneId,
                                    targetPaneId,
                                    direction,
                                ) =>
                                    setLayout((prev) =>
                                        moveTabToSplit(
                                            prev,
                                            sourcePaneId,
                                            targetPaneId,
                                            direction,
                                            filePath,
                                        ),
                                    )
                                }
                                onSplitFileAtPane={(
                                    paneId,
                                    direction,
                                    filePath,
                                ) =>
                                    setLayout((prev) =>
                                        splitPane(
                                            prev,
                                            paneId,
                                            direction,
                                            filePath,
                                        ),
                                    )
                                }
                                onMoveTabToNextPane={(paneId, filePath) =>
                                    setLayout((prev) =>
                                        moveTabToNextPane(
                                            prev,
                                            paneId,
                                            filePath,
                                        ),
                                    )
                                }
                                onTogglePaneMaximize={(paneId) =>
                                    setLayout((prev) =>
                                        toggleMaximizedPane(prev, paneId),
                                    )
                                }
                                onOpenAgent={() =>
                                    runCommand(AXON_COMMANDS.ASK_AXON)
                                }
                                onOpenTabInTerminal={handleOpenTabInTerminal}
                                onOpenFile={handleFileSelect}
                                onRevealInSidebar={handleRevealInSidebar}
                                onOpenSettings={() =>
                                    runCommand(AXON_COMMANDS.OPEN_SETTINGS)
                                }
                                onOpenTerminal={() => {
                                    runCommand(AXON_COMMANDS.TOGGLE_TERMINAL);
                                }}
                                onSelectTheme={(themeId: ThemeId) => {
                                    void handleSettingsSave(
                                        {
                                            ...settings,
                                            editor: {
                                                ...settings.editor,
                                                themeId,
                                            },
                                        },
                                        { announce: false },
                                    );
                                }}
                                onPreviewSettings={handleSettingsPreview}
                                onSaveSettings={handleSettingsSave}
                                onOpenExtensions={() => {
                                    if (!workspaceTrusted) {
                                        runCommand(
                                            AXON_COMMANDS.OPEN_EXTENSIONS,
                                        );
                                        return;
                                    }
                                    void window.axon.openExtensionsWindow(
                                        folderPath,
                                        { tab: "downloads", query: "icon" },
                                    );
                                }}
                                onOpenLanguageTools={() =>
                                    setLanguageToolsOpen(true)
                                }
                                onViewLogs={() => {
                                    setBottomPanelTab("output");
                                    setBottomPanelOpen(true);
                                    setTerminalOpen(false);
                                }}
                                onOpenNavigationTarget={
                                    handleOpenNavigationTarget
                                }
                                editorSettings={settings.editor}
                                languageServicesEnabled={
                                    settings.lsp.enabled && workspaceTrusted
                                }
                                currentThemeId={settings.editor.themeId}
                                themeItems={welcomeThemeItems}
                                themeSyntax={themeSyntax}
                                themeTokens={themeTokens}
                                navigationTarget={navigationTarget}
                                gitChanges={gitStatus?.changes ?? []}
                                isGitRepository={
                                    gitStatus?.isRepository ?? false
                                }
                                diagnostics={diagnostics}
                                deletedFiles={deletedFiles}
                                handleOpenFolder={() =>
                                    setFolderPickerIntent("folder")
                                }
                                handleNewFile={handleNewFile}
                                handleFolderChange={handleFolderChange}
                                nativeControlInset={zenNativeControlInset}
                            />
                        ) : (
                            <div className="flex flex-1 items-center justify-center bg-[var(--axon-editor-background)] text-[12px] text-[var(--axon-editor-foreground)] opacity-55">
                                loading editor...
                            </div>
                        )}
                    </div>

                    {workspaceTrusted && terminalContribution && (
                        <React.Suspense fallback={null}>
                            <Terminal
                                open={terminalOpen}
                                createNonce={terminalCreateNonce}
                                createWorkingDirectory={
                                    terminalCreateWorkingDirectory
                                }
                                editorSettings={settings.editor}
                                terminalSettings={settings.terminal}
                                terminalColors={terminalColors}
                                themeTokens={themeTokens}
                                workingDirectory={folderPath}
                                activePanelTab={
                                    bottomPanelOpen
                                        ? bottomPanelTab
                                        : "terminal"
                                }
                                outputEntries={outputEntries}
                                contribution={terminalContribution}
                                onActivePanelTabChange={(tab) => {
                                    if (tab === "terminal") {
                                        setBottomPanelOpen(false);
                                        setTerminalOpen(true);
                                        return;
                                    }
                                    setBottomPanelTab(tab);
                                    setBottomPanelOpen(true);
                                    setTerminalOpen(false);
                                }}
                                onHide={() => {
                                    setTerminalOpen(false);
                                    setBottomPanelOpen(false);
                                }}
                                onClearOutput={() =>
                                    runCommand(AXON_COMMANDS.CLEAR_OUTPUT)
                                }
                                onZoomChange={setTerminalZoomed}
                                nativeControlInset={terminalNativeControlInset}
                            />
                        </React.Suspense>
                    )}
                </div>

                {agentSidebarNode && (
                    <div
                        className="flex shrink-0"
                        style={{ order: agentSidebarOrder }}
                    >
                        {agentSidebarNode}
                    </div>
                )}
            </div>

            {spotifyPlayerOpen &&
                canShowSpotify &&
                spotifyState.status?.connected && (
                    <React.Suspense fallback={null}>
                        <SpotifyFloatingPlayer
                            playback={spotifyState.playback}
                            onPlay={spotifyActions.play}
                            onPause={spotifyActions.pause}
                            onNext={spotifyActions.next}
                            onPrevious={spotifyActions.previous}
                            onSeek={spotifyActions.seek}
                            onSetVolume={spotifyActions.setVolume}
                            onSetShuffle={spotifyActions.setShuffle}
                            onSetRepeat={spotifyActions.setRepeat}
                            devices={spotifyState.devices}
                            selectedDeviceId={spotifyState.selectedDeviceId}
                            loadingDevices={spotifyState.loadingDevices}
                            onSelectDevice={spotifyActions.selectDevice}
                            onRefreshDevices={spotifyActions.refreshDevices}
                            onClose={() => setSpotifyPlayerOpen(false)}
                        />
                    </React.Suspense>
                )}

            {chromeMounted && (
                <div className="axon-status-rail axon-zen-chrome">
                    <WorkbenchStatusBar visible={chromeMounted} {...props} />
                </div>
            )}

            {zenActive && <ZenCommandLine />}

            <WorkbenchOverlays {...props} />

            <WorkspaceSafetyOverlays {...props} />

            <ToastOverlayHost />
        </div>
    );
};

export default AxonWorkbenchLayout;
