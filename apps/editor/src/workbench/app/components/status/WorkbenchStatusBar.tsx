/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import StatusBar from "../../../../renderer/shared/components/status/StatusBar";
import type { WorkspaceIndexSummary } from "../../../../shared/workspace/workspaceIndex";
import { useEffect, useState } from "react";
import { AXON_COMMANDS } from "../../../../shared/commands/commands";
import { isVirtualTabPath } from "../../../../renderer/features/editor/lib/layout/navigation/tabIdentity";
import { AXON_GIT_GRAPH_TAB_PATH } from "@axon-builtin-git/git/lib/gitGraphTab";
import type { AxonWorkbenchLayoutProps } from "../../AxonAppView";

export default function WorkbenchStatusBar(props: AxonWorkbenchLayoutProps) {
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
    terminalOpen,
    themeTokens,
    visible = true,
  } = props;
  const [workspaceIndex, setWorkspaceIndex] = useState<WorkspaceIndexSummary | null>(null);

  useEffect(() => {
    if (!folderPath || !settings.editor.showWorkspaceStats) {
      setWorkspaceIndex(null);
      return;
    }
    let active = true;
    let refreshId = 0;
    let refreshTimer: number | null = null;
    const refreshWorkspaceIndex = () => {
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        const requestId = ++refreshId;
        void window.axon.getWorkspaceIndex(folderPath).then((summary) => {
          // Watchers can report a burst of changes while an earlier index is
          // still scanning. Only the newest scan is allowed to move the count.
          if (active && requestId === refreshId) setWorkspaceIndex(summary);
        });
      }, 100);
    };
    refreshWorkspaceIndex();
    const dispose = window.axon.onFolderChanged(refreshWorkspaceIndex);
    return () => {
      active = false;
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      dispose();
    };
  }, [folderPath, settings.editor.showWorkspaceStats]);

  if (!visible) return null;

  return (
    <StatusBar
      activeFile={activePane?.activeFile ?? null}
      codeSnapshotAvailable={Boolean(
        activePane?.activeFile && !isVirtualTabPath(activePane.activeFile),
      )}
      hasWorkspace={!!folderPath}
      language={language}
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
      gitGraphOpen={activePane?.activeFile === AXON_GIT_GRAPH_TAB_PATH}
      showWorkspaceStats={settings.editor.showWorkspaceStats}
      workspaceStats={workspaceIndex ? { files: workspaceIndex.indexedFileCount, folders: workspaceIndex.folderCount } : null}
      themeTokens={themeTokens}
      onToggleSidebar={() => setSidebarCollapsed((p: boolean) => !p)}
      onOpenWorkspaceSearch={() =>
        runCommand(AXON_COMMANDS.OPEN_WORKSPACE_SEARCH)
      }
      onToggleTerminal={() => runCommand(AXON_COMMANDS.TOGGLE_TERMINAL)}
      onToggleAgentSidebar={() => setAgentSidebarOpen((open: boolean) => !open)}
      onOpenProblems={() => runCommand(AXON_COMMANDS.OPEN_PROBLEMS_PANEL)}
      onOpenBottomPanel={(tab) =>
        runCommand(
          tab === "output"
            ? AXON_COMMANDS.OPEN_OUTPUT_PANEL
            : AXON_COMMANDS.OPEN_PROBLEMS_PANEL,
        )
      }
      onOpenCodeSnapshot={() => runCommand(AXON_COMMANDS.OPEN_CODE_SNAPSHOT)}
      onOpenLanguageTools={() => setLanguageToolsOpen((open: boolean) => !open)}
      onOpenSourceControl={() => runCommand(AXON_COMMANDS.OPEN_SOURCE_CONTROL)}
      onOpenGitGraph={() => handleFileSelect(AXON_GIT_GRAPH_TAB_PATH)}
      onOpenTests={() => runCommand(AXON_COMMANDS.OPEN_TEST_EXPLORER)}
      view={sidebarView}
      onViewChange={(nextView) => {
        if (nextView === "history") {
          runCommand(AXON_COMMANDS.OPEN_GIT_HISTORY);
        } else {
          setSidebarView(nextView);
        }
        setSidebarCollapsed(false);
      }}
    />
  );
}
