/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import StatusBar from "../../../../renderer/shared/components/status/StatusBar";
import { AXON_COMMANDS } from "../../../../shared/commands/commands";
import { isVirtualTabPath } from "../../../../renderer/features/editor/lib/layout/navigation/tabIdentity";
import {
    AXON_GIT_GRAPH_TAB_PATH,
    isGitGraphTabPath,
} from "@axon-builtin-git/git/lib/gitGraphTab";
import type { AxonWorkbenchLayoutProps } from "../../AxonAppView";

const WorkbenchStatusBar = (props: AxonWorkbenchLayoutProps) => {
    const {
        activePane,
        agentSidebarOpen,
        bottomPanelOpen,
        bottomPanelTab,
        cursorInfo,
        diagnosticCounts,
        folderPath,
        gitChangeCount,
        gitStatus,
        handleFileSelect,
        language,
        languageToolsOpen,
        runCommand,
        setAgentSidebarOpen,
        setLanguageToolsOpen,
        setSidebarCollapsed,
        setSidebarView,
        settings,
        sidebarCollapsed,
        sidebarView,
        spotifyState,
        terminalOpen,
        themeTokens,
        vimStatus,
        workspaceIndex,
        visible = true,
    } = props;

    if (!visible) return null;

    return (
        <StatusBar
            activeFile={activePane?.activeFile ?? null}
            codeSnapshotAvailable={Boolean(
                activePane?.activeFile &&
                    !isVirtualTabPath(activePane.activeFile),
            )}
            hasWorkspace={!!folderPath}
            language={language}
            vimMode={
                settings.editor.vimModeEnabled &&
                vimStatus?.filePath === (activePane?.activeFile ?? null)
                    ? vimStatus.mode
                    : null
            }
            languageToolsOpen={languageToolsOpen}
            cursor={cursorInfo}
            sidebarCollapsed={sidebarCollapsed}
            terminalOpen={terminalOpen}
            aiEnabled={settings.ai.enabled}
            agentSidebarOpen={agentSidebarOpen}
            bottomPanelOpen={bottomPanelOpen}
            bottomPanelTab={bottomPanelTab}
            problemCount={diagnosticCounts.total}
            errorCount={diagnosticCounts.error}
            warningCount={diagnosticCounts.warning}
            gitBranch={gitStatus?.branch ?? null}
            gitChangeCount={gitChangeCount}
            gitGraphOpen={isGitGraphTabPath(activePane?.activeFile ?? "")}
            showGitGraph={settings.editor.showGitGraph}
            showWorkspaceStats={settings.editor.showWorkspaceStats}
            workspaceStats={
                workspaceIndex
                    ? {
                          files: workspaceIndex.indexedFileCount,
                          folders: workspaceIndex.folderCount,
                      }
                    : null
            }
            themeTokens={themeTokens}
            onToggleSidebar={() => setSidebarCollapsed((p: boolean) => !p)}
            onOpenWorkspaceSearch={() =>
                runCommand(AXON_COMMANDS.OPEN_WORKSPACE_SEARCH)
            }
            onToggleTerminal={() => runCommand(AXON_COMMANDS.TOGGLE_TERMINAL)}
            onToggleAgentSidebar={() =>
                setAgentSidebarOpen((open: boolean) => !open)
            }
            onOpenProblems={() => runCommand(AXON_COMMANDS.OPEN_PROBLEMS_PANEL)}
            onOpenBottomPanel={(tab) =>
                runCommand(
                    tab === "output"
                        ? AXON_COMMANDS.OPEN_OUTPUT_PANEL
                        : AXON_COMMANDS.OPEN_PROBLEMS_PANEL,
                )
            }
            onOpenCodeSnapshot={() =>
                runCommand(AXON_COMMANDS.OPEN_CODE_SNAPSHOT)
            }
            onOpenLanguageTools={() =>
                setLanguageToolsOpen((open: boolean) => !open)
            }
            onOpenSourceControl={() =>
                runCommand(AXON_COMMANDS.OPEN_SOURCE_CONTROL)
            }
            onOpenGitGraph={() => handleFileSelect(AXON_GIT_GRAPH_TAB_PATH)}
            onOpenTests={() => runCommand(AXON_COMMANDS.OPEN_TEST_EXPLORER)}
            planningEnabled={
                settings.planning.enabled && settings.planning.showInSidebar
            }
            view={sidebarView}
            spotifyPlaying={spotifyState.playback?.is_playing ?? false}
            onViewChange={(nextView) => {
                if (nextView === "history") {
                    runCommand(AXON_COMMANDS.OPEN_GIT_HISTORY);
                } else if (
                    nextView === "spotify" &&
                    sidebarView === "spotify" &&
                    !sidebarCollapsed
                ) {
                    // The Spotify status icon is a toggle so a second click
                    // closes the listening sidebar instead of only refocusing it.
                    setSidebarCollapsed(true);
                    return;
                } else {
                    setSidebarView(nextView);
                }
                setSidebarCollapsed(false);
            }}
        />
    );
};

export default WorkbenchStatusBar;
