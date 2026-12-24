/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect, useRef, type MutableRefObject } from "react";
import {
    addRecentFolder,
    getWorkspaceTrustState,
} from "../../../../../renderer/features/sidebar";
import {
    createInitialLayout,
    openFileInPane,
} from "../../../../../renderer/features/editor/lib/layout/manager/layoutManager";
import {
    getTree,
    createFile,
    type FileNode,
} from "../../../../../renderer/shared/lib/backend/api";
import {
    markAxonPerformance,
    measureAxonPerformance,
} from "../../../../../renderer/shared/lib/perf/performanceMarks";
import {
    sanitizeRestoredLayout,
    type WorkspaceSession,
} from "../../../../../renderer/shared/lib/workspace/workspaceSession";
import {
    createWorkspaceRoot,
    resolveWorkspaceRootsForFolderOpen,
    type WorkspaceRoot,
} from "../../../../../renderer/shared/lib/workspace/workspaceRoots";
import {
    normalizeSettings,
    type AxonSettings,
} from "../../../../../shared/core/settings";
import type { Layout } from "../../../../../renderer/features/editor/lib/layout/types";
import { type GitStatusResult } from "../../../../../shared/workspace/git";
import { mergeGitStatusResult } from "../git/gitStatusMerge";
import type { BottomPanelTab } from "../../../../../platform/panel/bottomPanel";
import type {
    AppendOutput,
    RefreshGitStatus,
    StateSetter,
} from "../../../types/application";
import {
    createWorkspaceServiceCoordinator,
    type WorkspaceOpenSource,
    type WorkspaceServiceGeneration,
} from "../services/workspaceServiceCoordinator";

const GIT_DISCOVERY_ATTEMPTS = 3;
const GIT_DISCOVERY_RETRY_MS = 300;

async function loadGitStatusWithRetry(path: string) {
    let lastError: unknown;
    for (let attempt = 0; attempt < GIT_DISCOVERY_ATTEMPTS; attempt += 1) {
        try {
            return await window.axon.getGitStatus(path);
        } catch (error) {
            lastError = error;
            if (attempt + 1 < GIT_DISCOVERY_ATTEMPTS) {
                await new Promise((resolve) =>
                    window.setTimeout(
                        resolve,
                        GIT_DISCOVERY_RETRY_MS * (attempt + 1),
                    ),
                );
            }
        }
    }
    throw lastError;
}

interface WorkspaceHandlersOptions {
    allowSessionPersistenceRef: MutableRefObject<boolean>;
    appendOutput: AppendOutput;
    bottomPanelOpen: boolean;
    bottomPanelTab: BottomPanelTab;
    folderPath: string | null;
    refreshGitStatus: RefreshGitStatus;
    setActiveRootId: StateSetter<string | null>;
    setBottomPanelOpen: StateSetter<boolean>;
    setBottomPanelTab: StateSetter<BottomPanelTab>;
    setFolderPath: StateSetter<string | null>;
    setGitStatus: StateSetter<GitStatusResult | null>;
    setLayout: StateSetter<Layout>;
    setLoading: StateSetter<boolean>;
    setSettings: StateSetter<AxonSettings>;
    setSidebarCollapsed: StateSetter<boolean>;
    setSidebarWidth: StateSetter<number>;
    setTerminalCreateWorkingDirectory: StateSetter<string | null>;
    setTerminalOpen: StateSetter<boolean>;
    setTree: StateSetter<FileNode | null>;
    setWorkspaceRoots: StateSetter<WorkspaceRoot[]>;
    setWorkspaceTrustPromptPath: StateSetter<string | null>;
    sidebarCollapsed: boolean;
    sidebarWidth: number;
    terminalOpen: boolean;
    workspaceRoots: WorkspaceRoot[];
}

export function useWorkspaceHandlers({
    allowSessionPersistenceRef,
    appendOutput,
    bottomPanelOpen,
    bottomPanelTab,
    folderPath,
    refreshGitStatus,
    setActiveRootId,
    setBottomPanelOpen,
    setBottomPanelTab,
    setFolderPath,
    setGitStatus,
    setLayout,
    setLoading,
    setSettings,
    setSidebarCollapsed,
    setSidebarWidth,
    setTerminalCreateWorkingDirectory,
    setTerminalOpen,
    setTree,
    setWorkspaceRoots,
    setWorkspaceTrustPromptPath,
    sidebarCollapsed,
    sidebarWidth,
    terminalOpen,
    workspaceRoots,
}: WorkspaceHandlersOptions) {
    const workspaceCoordinatorRef = useRef(createWorkspaceServiceCoordinator());
    const authorizedRootPathsRef = useRef(new Set<string>());
    const appliedFolderPathRef = useRef<string | null>(null);

    // Session restore and multi-root switching can introduce roots that were
    // approved previously but are new to this renderer. Git status, tests, and
    // terminals all assert that the sender owns the root capability, so a second
    // Axon window has to re-authorize every root it restored before those panels
    // can discover the repository.
    useEffect(() => {
        for (const root of workspaceRoots) {
            if (authorizedRootPathsRef.current.has(root.path)) continue;
            authorizedRootPathsRef.current.add(root.path);
            void window.axon
                .authorizeWorkspaceRoot(root.path)
                .catch(() => authorizedRootPathsRef.current.delete(root.path));
        }
    }, [workspaceRoots]);

    const beginWorkspaceOpen = (path: string, source: WorkspaceOpenSource) =>
        workspaceCoordinatorRef.current.begin({ path, source });

    const handleOpenFolder = async () => {
        let generation: WorkspaceServiceGeneration | null = null;
        try {
            const path = await window.axon.openFolder();
            if (!path) return;
            generation = beginWorkspaceOpen(path, "picker");
            markAxonPerformance("axon.workspace.open.start", {
                source: "picker",
            });
            setLoading(true);
            appendOutput("workspace", `Opening ${path}`);
            markAxonPerformance("axon.workspace.tree.start", {
                source: "picker",
            });
            const fileTree = await getTree(path);
            if (!workspaceCoordinatorRef.current.isCurrent(generation)) return;
            markAxonPerformance("axon.workspace.tree.end", {
                source: "picker",
            });
            measureAxonPerformance(
                "axon.workspace.tree",
                "axon.workspace.tree.start",
                "axon.workspace.tree.end",
            );
            addRecentFolder(path);
            await handleFolderChange(path, fileTree, null, generation);
            markAxonPerformance("axon.workspace.open.end", {
                source: "picker",
            });
            measureAxonPerformance(
                "axon.workspace.open",
                "axon.workspace.open.start",
                "axon.workspace.open.end",
            );
            appendOutput("workspace", `Opened ${path}`, "success");
        } catch (err) {
            console.error("failed to load tree:", err);
            const message =
                err instanceof Error
                    ? `Failed to open folder: ${err.message}`
                    : "Failed to open folder.";
            appendOutput("workspace", message, "error");
        } finally {
            if (
                !generation ||
                workspaceCoordinatorRef.current.isCurrent(generation)
            ) {
                setLoading(false);
            }
        }
    };

    const handleSwitchWorkspaceRoot = async (path: string) => {
        if (path === folderPath) return;

        const generation = beginWorkspaceOpen(path, "root");
        try {
            setLoading(true);
            appendOutput("workspace", `Switching to ${path}`);
            markAxonPerformance("axon.workspace.switch.start", {
                source: "root",
            });
            markAxonPerformance("axon.workspace.tree.start", {
                source: "root",
            });
            const fileTree = await getTree(path);
            if (!workspaceCoordinatorRef.current.isCurrent(generation)) return;
            markAxonPerformance("axon.workspace.tree.end", { source: "root" });
            measureAxonPerformance(
                "axon.workspace.tree",
                "axon.workspace.tree.start",
                "axon.workspace.tree.end",
            );
            addRecentFolder(path);
            await handleFolderChange(
                path,
                fileTree,
                {
                    folderPath: path,
                    roots: workspaceRoots,
                    activeRootId:
                        workspaceRoots.find((root) => root.path === path)?.id ??
                        path,
                    layout: createInitialLayout(),
                    sidebarCollapsed,
                    sidebarWidth,
                    terminalOpen,
                    bottomPanelOpen,
                    bottomPanelTab,
                },
                generation,
            );
            markAxonPerformance("axon.workspace.switch.end", {
                source: "root",
            });
            measureAxonPerformance(
                "axon.workspace.switch",
                "axon.workspace.switch.start",
                "axon.workspace.switch.end",
            );
            appendOutput("workspace", `Switched to ${path}`, "success");
        } catch (err) {
            console.error("failed to switch workspace root:", err);
            appendOutput(
                "workspace",
                "Failed to switch workspace root.",
                "error",
            );
        } finally {
            if (workspaceCoordinatorRef.current.isCurrent(generation)) {
                setLoading(false);
            }
        }
    };

    const handleFolderChange = async (
        path: string,
        fileTree: FileNode,
        restoredSession?: WorkspaceSession | null,
        openGeneration?: WorkspaceServiceGeneration,
        sourceOverride?: WorkspaceOpenSource,
    ) => {
        const generation =
            openGeneration ??
            workspaceCoordinatorRef.current.begin({
                path,
                source:
                    sourceOverride ?? (restoredSession ? "session" : "recent"),
                restored: restoredSession ? true : false,
            });
        markAxonPerformance("axon.workspace.apply.start", {
            restored: restoredSession ? true : false,
            generationId: generation.id,
        });
        allowSessionPersistenceRef.current = true;
        const restoredRoots =
            restoredSession?.roots && restoredSession.roots.length > 0
                ? restoredSession.roots
                : [];
        const nextRoots = resolveWorkspaceRootsForFolderOpen({
            path,
            restoredRoots,
            trusted: getWorkspaceTrustState(path),
        });
        const nextActiveRoot =
            nextRoots.find((root) => root.path === path) ??
            createWorkspaceRoot(path);

        setWorkspaceRoots(nextRoots);
        setActiveRootId(nextActiveRoot.id);
        setFolderPath(path);
        // A duplicate open of the same folder (restore plus a CLI open arriving
        // late) must not erase Git state that is already painted. Only a real
        // workspace switch clears it.
        const isSameWorkspace = appliedFolderPathRef.current === path;
        appliedFolderPathRef.current = path;
        if (!isSameWorkspace) setGitStatus(null);
        setTree(fileTree);
        setLayout(
            restoredSession?.layout
                ? sanitizeRestoredLayout(restoredSession.layout, fileTree)
                : createInitialLayout(),
        );

        // Opening another project should reset project-scoped UI. When this call is
        // fed by session restore, we apply the persisted chrome state; when it is a
        // fresh folder switch, the absent session naturally resets panels and panes.
        setTerminalOpen(restoredSession?.terminalOpen === true);
        setSidebarCollapsed(restoredSession?.sidebarCollapsed === true);
        setSidebarWidth(restoredSession?.sidebarWidth ?? 208);
        setBottomPanelOpen(restoredSession?.bottomPanelOpen === true);
        setBottomPanelTab("output");
        setTerminalCreateWorkingDirectory(null);
        appendOutput("workspace", `Loaded file tree for ${path}`);
        if (getWorkspaceTrustState(path) === null) {
            setWorkspaceTrustPromptPath(path);
        }

        markAxonPerformance("axon.workspace.apply.end", {
            restored: restoredSession ? true : false,
            generationId: generation.id,
        });
        measureAxonPerformance(
            "axon.workspace.apply",
            "axon.workspace.apply.start",
            "axon.workspace.apply.end",
        );
        workspaceCoordinatorRef.current.markVisible(generation);

        markAxonPerformance("axon.workspace.services.start", {
            restored: restoredSession ? true : false,
            generationId: generation.id,
        });

        // The project should become visible as soon as the file tree is available.
        // Settings hydration, watcher startup, and Git status are useful, but they
        // are not prerequisites for showing the workspace. Running them in the
        // background keeps folder selection feeling local and immediate while the
        // stale request guard prevents a slow previous workspace from repainting
        // state after the user has already opened another folder.
        const coordinator = workspaceCoordinatorRef.current;
        void Promise.allSettled([
            coordinator.runPhase(
                generation,
                "settings",
                () => window.axon.getSettings(path),
                {
                    onSuccess: (workspaceSettings) =>
                        setSettings(normalizeSettings(workspaceSettings)),
                    onError: (err) => {
                        console.error(
                            "failed to load workspace settings:",
                            err,
                        );
                        appendOutput(
                            "settings",
                            "Failed to load workspace settings.",
                            "error",
                        );
                    },
                },
            ),
            coordinator.runPhase(
                generation,
                "watcher",
                () => window.axon.watchFolder(path),
                {
                    onSuccess: () =>
                        appendOutput(
                            "workspace",
                            "Watching workspace changes.",
                        ),
                    onError: (err) => {
                        console.error("failed to watch workspace:", err);
                        appendOutput(
                            "workspace",
                            "Failed to watch workspace changes.",
                            "error",
                        );
                    },
                },
            ),
        ]).finally(() => {
            if (!coordinator.isCurrent(generation)) return;
            markAxonPerformance("axon.workspace.services.end", {
                restored: restoredSession ? true : false,
                generationId: generation.id,
            });
            measureAxonPerformance(
                "axon.workspace.services",
                "axon.workspace.services.start",
                "axon.workspace.services.end",
            );
        });

        // Git discovery stays off the workspace-open critical path. A cold,
        // slow, or credential-blocked `git` process must not hold the loading
        // state for minutes when the file tree is already usable.
        void coordinator.runPhase(
            generation,
            "git",
            () => loadGitStatusWithRetry(path),
            {
                onSuccess: (status) =>
                    setGitStatus((current) =>
                        mergeGitStatusResult(current, status),
                    ),
                onError: (err) => {
                    // A slow failing probe must not erase a status that a later refresh
                    // already painted. The initial state is null, so leaving it alone is
                    // also the correct result when Git never answers at all.
                    appendOutput(
                        "git",
                        `Failed to discover the Git repository: ${
                            err instanceof Error ? err.message : String(err)
                        }`,
                        "error",
                    );
                },
            },
        );
    };

    const handleRefresh = async () => {
        if (!folderPath) return;
        try {
            const fileTree = await getTree(folderPath);
            setTree(fileTree);
            await refreshGitStatus({ silent: true });
            appendOutput("workspace", "Refreshed file tree.");
        } catch (err) {
            console.error("failed to refresh tree:", err);
            appendOutput("workspace", "Failed to refresh file tree.", "error");
        }
    };

    const handleNewFile = async () => {
        if (!folderPath) return;
        try {
            const name = `untitled-${Date.now()}.ts`;
            const path = `${folderPath}/${name}`;
            await createFile(path);
            await handleRefresh();
            setLayout((prev) => openFileInPane(prev, prev.activePaneId, path));
            appendOutput("file", `Created ${name}`, "success");
        } catch (err) {
            console.error("failed to create file:", err);
            appendOutput("workspace", "Failed to create file.", "error");
        }
    };

    // File selection is passed through every editor pane, including memoized
    // Markdown previews. Keeping this callback stable prevents unrelated app
    // state such as the two-second Git heartbeat from invalidating those panes;
    // setLayout already supplies the current layout when a real selection occurs.
    const handleFileSelect = useCallback(
        (filePath: string) => {
            setLayout((prev) =>
                openFileInPane(prev, prev.activePaneId, filePath),
            );
        },
        [setLayout],
    );

    return {
        handleFileSelect,
        handleFolderChange,
        handleNewFile,
        handleOpenFolder,
        handleRefresh,
        handleSwitchWorkspaceRoot,
    };
}
