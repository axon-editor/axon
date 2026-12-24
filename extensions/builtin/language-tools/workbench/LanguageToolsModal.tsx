/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Download,
    RefreshCw,
    ScrollText,
    Square,
    Trash2,
    X,
    Zap,
} from "lucide-react";
import { type LanguageServerStatus } from "@axon-editor/shared/editor/language/lsp/lsp";
import {
    isManagedLanguageToolProgressActive,
    type ManagedLanguageToolId,
    type ManagedLanguageToolProgress,
    type ManagedLanguageToolStatus,
} from "@axon-editor/shared/editor/language/tools/languageTools";
import { enableManagedLanguageToolPrompt } from "@axon-editor/renderer/features/languageTools/languageToolPreferences";
import Tooltip from "@axon-editor/renderer/shared/components/primitives/Tooltip";
import {
    normalizeLanguage,
    serverMatchesLanguage,
} from "./lib/workspaceLanguageTools";

interface Props {
    open: boolean;
    folderPath: string | null;
    activeFile: string | null;
    language: string;
    onClose: () => void;
    onViewLogs: () => void;
}

type CatalogScope = "workspace" | "all";
type WorkspaceAction = "start" | "stop" | "restart";

function statusClass(status: LanguageServerStatus["status"]) {
    if (status === "running") {
        return "bg-[#15321f] text-[#90c8a0]";
    }
    if (status === "starting") {
        return "bg-[var(--axon-panel-overlay-hover)] text-[var(--axon-syntax-function)]";
    }
    if (status === "available") {
        return "bg-[#1c2636] text-[#9fb7e8]";
    }
    if (status === "failed") {
        return "bg-[#341b20] text-[#ff8b92]";
    }
    return "bg-[var(--axon-panel-overlay-hover)] text-[var(--axon-editor-foreground)] opacity-65";
}

function installProgressLabel(progress: ManagedLanguageToolProgress) {
    if (progress.message) return progress.message;
    if (progress.phase === "downloading") {
        return typeof progress.percent === "number"
            ? `Downloading ${Math.round(progress.percent)}%`
            : "Downloading";
    }
    if (progress.phase === "verifying") return "Verifying download";
    if (progress.phase === "extracting") return "Extracting downloaded package";
    if (progress.phase === "installing") return "Finalizing installation";
    if (progress.phase === "cancelling") return "Cancelling installation";
    return "Resolving language tools";
}

export default function LanguageToolsModal({
    open,
    folderPath,
    activeFile,
    language,
    onClose,
    onViewLogs,
}: Props) {
    const [scope, setScope] = useState<CatalogScope>("workspace");
    const [servers, setServers] = useState<LanguageServerStatus[]>([]);
    const [managedTools, setManagedTools] = useState<
        ManagedLanguageToolStatus[]
    >([]);
    const [progressByTool, setProgressByTool] = useState(
        () => new Map<ManagedLanguageToolId, ManagedLanguageToolProgress>(),
    );
    const [uninstallingTool, setUninstallingTool] =
        useState<ManagedLanguageToolId | null>(null);
    const [workspaceAction, setWorkspaceAction] =
        useState<WorkspaceAction | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            const [nextServers, nextTools, activeInstallations] =
                await Promise.all([
                    folderPath
                        ? scope === "workspace"
                            ? window.axon.getWorkspaceLanguageServerStatus(
                                  folderPath,
                                  language,
                              )
                            : window.axon.getLanguageServerStatus(folderPath)
                        : Promise.resolve([]),
                    window.axon.listManagedLanguageTools(),
                    window.axon.listManagedLanguageToolInstallProgress(),
                ]);
            setServers(nextServers);
            setManagedTools(nextTools);
            setProgressByTool(
                new Map(
                    activeInstallations
                        .filter(
                            (candidate) =>
                                isManagedLanguageToolProgressActive(
                                    candidate,
                                ) &&
                                nextTools.some(
                                    (tool) => tool.id === candidate.id,
                                ),
                        )
                        .map((candidate) => [candidate.id, candidate]),
                ),
            );
        } catch (error) {
            setMessage(error instanceof Error ? error.message : String(error));
        } finally {
            setLoading(false);
        }
    }, [folderPath, language, scope]);

    useEffect(() => {
        if (!open) return;
        setScope("workspace");
        setMessage(null);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        void refresh();
    }, [open, refresh]);

    useEffect(() => {
        if (!open) return;
        return window.axon.onManagedLanguageToolProgress((event) => {
            if (!managedTools.some((tool) => tool.id === event.id)) return;
            setProgressByTool((current) => {
                const next = new Map(current);
                if (isManagedLanguageToolProgressActive(event))
                    next.set(event.id, event);
                else next.delete(event.id);
                return next;
            });
            if (!isManagedLanguageToolProgressActive(event)) {
                void refresh();
            }
        });
    }, [managedTools, open, refresh]);

    const workspaceServers = useMemo(
        () =>
            servers.filter(
                (server) =>
                    server.relevant ||
                    server.running ||
                    serverMatchesLanguage(server, language),
            ),
        [language, servers],
    );
    const visibleServers = scope === "workspace" ? workspaceServers : servers;
    const visibleServerIds = new Set(visibleServers.map((server) => server.id));
    const visibleTools = managedTools.filter(
        (tool) =>
            scope === "all" ||
            visibleServerIds.has(tool.id as LanguageServerStatus["id"]) ||
            tool.languages.some(
                (candidate) =>
                    normalizeLanguage(candidate) ===
                    normalizeLanguage(language),
            ),
    );
    const toolsById = new Map(visibleTools.map((tool) => [tool.id, tool]));
    const standaloneTools = visibleTools.filter(
        (tool) => !servers.some((server) => server.id === tool.id),
    );

    const installTool = async (tool: ManagedLanguageToolStatus) => {
        setProgressByTool((current) =>
            new Map(current).set(tool.id, { id: tool.id, phase: "resolving" }),
        );
        setMessage(null);
        try {
            const result = await window.axon.installManagedLanguageTool(
                tool.id,
            );
            setMessage(result.message);
            if (result.ok && folderPath && tool.languages[0]) {
                enableManagedLanguageToolPrompt(tool.id);
                const startResult =
                    await window.axon.startLanguageServerForLanguage({
                        folderPath,
                        languageId: tool.languages[0],
                    });
                setMessage(`${result.message} ${startResult.message}`);
            }
        } catch (error) {
            setMessage(error instanceof Error ? error.message : String(error));
            setProgressByTool((current) => {
                const next = new Map(current);
                next.delete(tool.id);
                return next;
            });
        } finally {
            await refresh();
        }
    };

    const uninstallTool = async (tool: ManagedLanguageToolStatus) => {
        if (!folderPath || tool.requiredBy.length > 0) return;
        setUninstallingTool(tool.id);
        setMessage(null);
        try {
            await window.axon.stopLanguageServers(folderPath);
            const result = await window.axon.uninstallManagedLanguageTool(
                tool.id,
            );
            setMessage(result.message);
            await window.axon.startLanguageServers(folderPath);
            await refresh();
        } catch (error) {
            setMessage(error instanceof Error ? error.message : String(error));
        } finally {
            setUninstallingTool(null);
        }
    };

    const runWorkspaceAction = async (action: WorkspaceAction) => {
        if (!folderPath) return;
        setWorkspaceAction(action);
        setMessage(null);
        try {
            const result =
                action === "start"
                    ? await window.axon.startLanguageServers(folderPath)
                    : action === "stop"
                      ? await window.axon.stopLanguageServers(folderPath)
                      : await window.axon
                            .stopLanguageServers(folderPath)
                            .then(() =>
                                window.axon.startLanguageServers(folderPath),
                            );
            setMessage(result.message);
            setServers(result.servers);
            await refresh();
        } catch (error) {
            setMessage(error instanceof Error ? error.message : String(error));
        } finally {
            setWorkspaceAction(null);
        }
    };

    if (!open) return null;

    const renderToolActions = (tool: ManagedLanguageToolStatus | undefined) => {
        if (!tool) return null;
        const toolProgress = progressByTool.get(tool.id) ?? null;
        const busy = isManagedLanguageToolProgressActive(toolProgress);
        if (busy) {
            return (
                <button
                    type="button"
                    onClick={() =>
                        void window.axon.cancelManagedLanguageToolInstall(
                            tool.id,
                        )
                    }
                    disabled={toolProgress?.phase === "cancelling"}
                    className="flex h-7 cursor-pointer items-center gap-1.5 rounded px-2 text-[10px] text-[var(--axon-editor-foreground)] hover:bg-[var(--axon-panel-overlay-hover)]"
                >
                    <Square size={10} />
                    {toolProgress?.phase === "cancelling"
                        ? "Cancelling"
                        : toolProgress?.percent !== undefined
                          ? `Cancel ${Math.round(toolProgress.percent)}%`
                          : "Cancel"}
                </button>
            );
        }

        return (
            <div className="flex items-center gap-1">
                <Tooltip
                    label={
                        !tool.supported
                            ? tool.detail
                            : tool.updateAvailable
                              ? "Update"
                              : tool.installed
                                ? "Repair"
                                : "Install"
                    }
                    side="top"
                >
                    <button
                        type="button"
                        aria-label={
                            !tool.supported
                                ? tool.detail
                                : tool.updateAvailable
                                  ? "Update"
                                  : tool.installed
                                    ? "Repair"
                                    : "Install"
                        }
                        onClick={() => void installTool(tool)}
                        disabled={!tool.supported || busy}
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-55 hover:bg-[var(--axon-panel-overlay-hover)] hover:text-[var(--axon-syntax-function)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
                    >
                        {tool.installed ? (
                            <RefreshCw size={12} />
                        ) : (
                            <Download size={12} />
                        )}
                    </button>
                </Tooltip>
                {tool.installed ? (
                    <Tooltip label="Uninstall" side="top">
                        <button
                            type="button"
                            aria-label="Uninstall"
                            onClick={() => void uninstallTool(tool)}
                            disabled={
                                uninstallingTool !== null ||
                                busy ||
                                tool.requiredBy.length > 0
                            }
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#ff8b92] opacity-55 hover:bg-[#341b20] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
                        >
                            <Trash2 size={12} />
                        </button>
                    </Tooltip>
                ) : null}
            </div>
        );
    };

    return (
        <div
            className="fixed inset-x-0 bottom-8 top-0 z-50"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div className="absolute bottom-1 right-2 flex max-h-[min(620px,calc(100vh-52px))] w-[min(430px,calc(100vw-16px))] flex-col overflow-hidden rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] shadow-2xl">
                <div className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--axon-panel-border)] px-3">
                    <div className="flex min-w-0 items-center gap-2">
                        <Zap
                            size={14}
                            className="text-[var(--axon-syntax-function)]"
                        />
                        <div className="min-w-0">
                            <div className="text-[12px] font-medium text-[var(--axon-editor-foreground)]">
                                Language Tools
                            </div>
                            <div className="max-w-64 truncate text-[10px] text-[var(--axon-editor-foreground)] opacity-45">
                                {activeFile ?? "No active file"}
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-1">
                        <Tooltip label="Refresh" side="bottom">
                            <button
                                type="button"
                                aria-label="Refresh"
                                onClick={() => void refresh()}
                                disabled={loading}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                            >
                                <RefreshCw size={12} />
                            </button>
                        </Tooltip>
                        <Tooltip label="Close" side="bottom">
                            <button
                                type="button"
                                aria-label="Close language tools"
                                onClick={onClose}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                            >
                                <X size={14} />
                            </button>
                        </Tooltip>
                    </div>
                </div>

                <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--axon-panel-border)] px-3">
                    <div className="flex rounded border border-[var(--axon-panel-border)] p-0.5">
                        {(["workspace", "all"] as const).map((value) => (
                            <button
                                key={value}
                                type="button"
                                onClick={() => setScope(value)}
                                className={`h-6 cursor-pointer rounded px-2.5 text-[10px] capitalize transition-colors ${
                                    scope === value
                                        ? "bg-[var(--axon-panel-overlay-hover)] text-[var(--axon-editor-foreground)]"
                                        : "text-[var(--axon-editor-foreground)] opacity-45 hover:opacity-80"
                                }`}
                            >
                                {value}
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-1">
                        <Tooltip label="Start workspace servers" side="bottom">
                            <button
                                type="button"
                                aria-label="Start workspace servers"
                                disabled={
                                    !folderPath || workspaceAction !== null
                                }
                                onClick={() => void runWorkspaceAction("start")}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 hover:bg-[var(--axon-panel-overlay-hover)] hover:text-[var(--axon-syntax-function)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
                            >
                                <Zap size={12} />
                            </button>
                        </Tooltip>
                        <Tooltip
                            label="Restart workspace servers"
                            side="bottom"
                        >
                            <button
                                type="button"
                                aria-label="Restart workspace servers"
                                disabled={
                                    !folderPath || workspaceAction !== null
                                }
                                onClick={() =>
                                    void runWorkspaceAction("restart")
                                }
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
                            >
                                <RefreshCw size={12} />
                            </button>
                        </Tooltip>
                        <Tooltip label="Stop workspace servers" side="bottom">
                            <button
                                type="button"
                                aria-label="Stop workspace servers"
                                disabled={
                                    !folderPath || workspaceAction !== null
                                }
                                onClick={() => void runWorkspaceAction("stop")}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 hover:bg-[var(--axon-panel-overlay-hover)] hover:text-[#ff8b92] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
                            >
                                <Square size={11} />
                            </button>
                        </Tooltip>
                        <Tooltip label="LSP logs" side="bottom">
                            <button
                                type="button"
                                aria-label="Open LSP logs"
                                onClick={onViewLogs}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                            >
                                <ScrollText size={12} />
                            </button>
                        </Tooltip>
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-2">
                    {visibleServers.map((server) => {
                        const tool = toolsById.get(
                            server.id as ManagedLanguageToolId,
                        );
                        const toolProgress = tool
                            ? (progressByTool.get(tool.id) ?? null)
                            : null;
                        return (
                            <div
                                key={server.id}
                                className="mb-1 flex min-h-12 items-center gap-2 rounded border border-[var(--axon-panel-border)] px-2.5 py-2 last:mb-0"
                            >
                                <span
                                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                        server.status === "running"
                                            ? "bg-[#54d6b5]"
                                            : server.status === "starting"
                                              ? "bg-[var(--axon-syntax-function)]"
                                              : server.status === "failed"
                                                ? "bg-[#ff8b92]"
                                                : "bg-[#586478]"
                                    }`}
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <span className="truncate text-[12px] font-medium text-[var(--axon-editor-foreground)]">
                                            {server.label}
                                        </span>
                                        <span
                                            className={`rounded px-1.5 py-0.5 text-[9px] ${statusClass(server.status)}`}
                                        >
                                            {tool?.installed &&
                                            server.status === "available"
                                                ? "ready"
                                                : server.status}
                                        </span>
                                        {serverMatchesLanguage(
                                            server,
                                            language,
                                        ) ? (
                                            <span className="text-[9px] text-[var(--axon-syntax-function)]">
                                                active
                                            </span>
                                        ) : null}
                                    </div>
                                    <div className="mt-0.5 truncate text-[10px] text-[var(--axon-editor-foreground)] opacity-45">
                                        {toolProgress
                                            ? installProgressLabel(toolProgress)
                                            : (server.lastError ??
                                              server.detail)}
                                    </div>
                                    {toolProgress ? (
                                        <div className="mt-1.5 h-1 overflow-hidden rounded bg-[var(--axon-panel-overlay-hover)]">
                                            <div
                                                className={`h-full bg-[var(--axon-syntax-function)] transition-[width] duration-150 ${
                                                    typeof toolProgress.percent ===
                                                    "number"
                                                        ? ""
                                                        : "animate-pulse"
                                                }`}
                                                style={{
                                                    width:
                                                        typeof toolProgress.percent ===
                                                        "number"
                                                            ? `${toolProgress.percent}%`
                                                            : "100%",
                                                }}
                                            />
                                        </div>
                                    ) : null}
                                </div>
                                {renderToolActions(tool)}
                            </div>
                        );
                    })}

                    {standaloneTools.map((tool) => (
                        <div
                            key={tool.id}
                            className="mb-1 flex min-h-12 items-center gap-2 rounded border border-[var(--axon-panel-border)] px-2.5 py-2 last:mb-0"
                        >
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#586478]" />
                            <div className="min-w-0 flex-1">
                                <div className="truncate text-[12px] font-medium text-[var(--axon-editor-foreground)]">
                                    {tool.label}
                                </div>
                                <div className="mt-0.5 truncate text-[10px] text-[var(--axon-editor-foreground)] opacity-45">
                                    {progressByTool.has(tool.id)
                                        ? installProgressLabel(
                                              progressByTool.get(tool.id)!,
                                          )
                                        : tool.detail}
                                </div>
                                {progressByTool.has(tool.id) ? (
                                    <div className="mt-1.5 h-1 overflow-hidden rounded bg-[var(--axon-panel-overlay-hover)]">
                                        <div
                                            className={`h-full bg-[var(--axon-syntax-function)] transition-[width] duration-150 ${
                                                typeof progressByTool.get(
                                                    tool.id,
                                                )?.percent === "number"
                                                    ? ""
                                                    : "animate-pulse"
                                            }`}
                                            style={{
                                                width:
                                                    typeof progressByTool.get(
                                                        tool.id,
                                                    )?.percent === "number"
                                                        ? `${progressByTool.get(tool.id)?.percent}%`
                                                        : "100%",
                                            }}
                                        />
                                    </div>
                                ) : null}
                            </div>
                            {renderToolActions(tool)}
                        </div>
                    ))}

                    {visibleServers.length === 0 &&
                    standaloneTools.length === 0 ? (
                        <div className="px-3 py-8 text-center text-[11px] text-[var(--axon-editor-foreground)] opacity-40">
                            No workspace languages detected
                        </div>
                    ) : null}
                </div>

                {message ? (
                    <div className="shrink-0 border-t border-[var(--axon-panel-border)] px-3 py-2 text-[10px] leading-4 text-[var(--axon-editor-foreground)] opacity-55">
                        {message}
                    </div>
                ) : null}

                {scope === "workspace" ? (
                    <button
                        type="button"
                        onClick={() => setScope("all")}
                        className="h-9 shrink-0 cursor-pointer border-t border-[var(--axon-panel-border)] px-3 text-left text-[10px] text-[var(--axon-syntax-function)] hover:bg-[var(--axon-panel-overlay-hover)]"
                    >
                        Browse all language tools
                    </button>
                ) : null}
            </div>
        </div>
    );
}
