/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    Bug,
    CircleDot,
    Download,
    LoaderCircle,
    Play,
    SkipBack,
    SkipForward,
    Square,
    X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type {
    DebuggerAdapterId,
    DebuggerAdapterStatus,
} from "@axon-editor/shared/editor/debugging/debugger";
import type { DapSessionSnapshot } from "@axon-editor/shared/editor/debugging/dap";

interface Breakpoint {
    filePath: string;
    lineNumber: number;
}

interface Props {
    activeFilePath: string | null;
    debuggerTypes: string[];
    onClose: () => void;
}

export default function DebuggerModal({
    activeFilePath,
    debuggerTypes,
    onClose,
}: Props) {
    const [breakpoints, setBreakpoints] = useState<Breakpoint[]>([]);
    const [adapterStatuses, setAdapterStatuses] = useState<
        DebuggerAdapterStatus[]
    >([]);
    const [installingType, setInstallingType] =
        useState<DebuggerAdapterId | null>(null);
    const [setupMessage, setSetupMessage] = useState<string | null>(null);
    const [session, setSession] = useState<DapSessionSnapshot | null>(null);
    const [watchExpression, setWatchExpression] = useState("");
    const [watchResult, setWatchResult] = useState<string | null>(null);
    const [goMode, setGoMode] = useState<"debug" | "test" | "exec">("debug");

    useEffect(() => {
        void window.axon.listDebuggerAdapters().then(setAdapterStatuses);
    }, []);

    useEffect(() => {
        const dispose = window.axon.onDebuggerEvent((event) => {
            if (event.type === "snapshot") setSession(event.snapshot);
            if (event.type === "closed") setSession(null);
        });
        return dispose;
    }, []);

    const installAdapter = (id: DebuggerAdapterId) => {
        setInstallingType(id);
        setSetupMessage(null);
        void window.axon
            .installDebuggerAdapter(id)
            .then((result) => {
                setSetupMessage(result.message);
                return window.axon.listDebuggerAdapters();
            })
            .then(setAdapterStatuses)
            .finally(() => setInstallingType(null));
    };

    const startDebugger = (id: DebuggerAdapterId) => {
        if (!activeFilePath) return;
        const pathParts = activeFilePath.split(/[\\/]/u);
        const cwd = pathParts.slice(0, -1).join("/") || ".";
        setSetupMessage(null);
        void window.axon
            .startDebuggerSession({
                adapterId: id,
                program: activeFilePath,
                cwd,
                args: [],
                mode: id === "go" ? goMode : undefined,
                breakpoints: breakpoints.map((breakpoint) => ({
                    filePath: breakpoint.filePath,
                    lineNumber: breakpoint.lineNumber,
                })),
            })
            .then(setSession)
            .catch((error: Error) => setSetupMessage(error.message));
    };

    const stopDebugger = () => {
        if (session)
            void window.axon
                .stopDebuggerSession(session.sessionId)
                .then(() => setSession(null));
    };

    const sendDebuggerRequest = (
        command: string,
        argumentsValue?: Record<string, unknown>,
    ) => {
        if (!session) return;
        void window.axon.requestDebugger(
            session.sessionId,
            command,
            argumentsValue,
        );
    };

    const evaluateWatch = () => {
        if (!session || !watchExpression.trim()) return;
        void window.axon
            .requestDebugger(session.sessionId, "evaluate", {
                expression: watchExpression,
                frameId: session.currentFrameId ?? session.stackFrames[0]?.id,
                context: "watch",
            })
            .then((response) => {
                const body = (response as { body?: { result?: string } }).body;
                setWatchResult(body?.result ?? "No value returned.");
            });
    };

    useEffect(() => {
        const handleBreakpointChanged = (event: Event) => {
            const detail = (
                event as CustomEvent<Breakpoint & { enabled: boolean }>
            ).detail;
            const existing = breakpoints.filter(
                (breakpoint) =>
                    breakpoint.filePath !== detail.filePath ||
                    breakpoint.lineNumber !== detail.lineNumber,
            );
            const next = detail.enabled
                ? [
                      ...existing,
                      {
                          filePath: detail.filePath,
                          lineNumber: detail.lineNumber,
                      },
                  ]
                : existing;
            setBreakpoints(next);
            if (session) {
                // DAP replaces all breakpoints for a source in one request, including
                // an empty list when the final gutter breakpoint is removed.
                void window.axon.requestDebugger(
                    session.sessionId,
                    "setBreakpoints",
                    {
                        source: { path: detail.filePath },
                        breakpoints: next
                            .filter(
                                (breakpoint) =>
                                    breakpoint.filePath === detail.filePath,
                            )
                            .map((breakpoint) => ({
                                line: breakpoint.lineNumber,
                            })),
                    },
                );
            }
        };

        window.addEventListener(
            "axon:debugBreakpointChanged",
            handleBreakpointChanged,
        );
        return () =>
            window.removeEventListener(
                "axon:debugBreakpointChanged",
                handleBreakpointChanged,
            );
    }, [breakpoints, session]);

    return (
        <div
            className="axon-modal-overlay fixed inset-0 z-[80] flex items-center justify-center bg-black/35 p-8"
            onMouseDown={onClose}
        >
            <section
                className="flex h-[min(620px,calc(100vh-4rem))] w-[min(900px,calc(100vw-4rem))] flex-col overflow-hidden rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] shadow-2xl"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <header className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--axon-panel-border)] px-4">
                    <div className="flex items-center gap-2 text-[12px] text-[var(--axon-editor-foreground)]">
                        <Bug
                            size={14}
                            className="text-[var(--axon-syntax-function)]"
                        />{" "}
                        Debugger
                    </div>
                    <button
                        type="button"
                        aria-label="Close debugger"
                        onClick={onClose}
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded opacity-55 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                    >
                        <X size={14} />
                    </button>
                </header>
                <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_18rem]">
                    <div className="border-r border-[var(--axon-panel-border)] p-5">
                        <div className="text-[11px] uppercase tracking-[0.14em] opacity-45">
                            Run and Debug
                        </div>
                        <div className="mt-3 rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] p-4">
                            <div className="text-[13px] text-[var(--axon-editor-foreground)]">
                                Debug adapter ready
                            </div>
                            <div className="mt-1 text-[11px] leading-5 opacity-55">
                                Breakpoints are active in the editor. Choose a
                                contributed adapter when launch configuration
                                support is available.
                            </div>
                            <div className="mt-4 flex flex-wrap gap-2">
                                {debuggerTypes.map((type) => {
                                    const status = adapterStatuses.find(
                                        (candidate) => candidate.id === type,
                                    );
                                    const adapterId = type as DebuggerAdapterId;
                                    const isInstalling =
                                        installingType === adapterId;
                                    const isActive =
                                        session?.adapterId === adapterId;
                                    const canInstall =
                                        adapterId === "node" ||
                                        adapterId === "go" ||
                                        adapterId === "python" ||
                                        adapterId === "cpp" ||
                                        adapterId === "rust";
                                    return (
                                        <div
                                            key={type}
                                            className="flex items-center gap-1.5 rounded border border-[var(--axon-panel-border)] px-2 py-1.5 text-[11px]"
                                        >
                                            <Play
                                                size={12}
                                                className="opacity-45"
                                            />
                                            <span>{status?.label ?? type}</span>
                                            <span className="opacity-50">
                                                {status?.state ?? "checking"}
                                            </span>
                                            {(status?.state === "installed" ||
                                                status?.state ===
                                                    "available") && (
                                                <button
                                                    type="button"
                                                    aria-label={`${isActive ? "Stop" : "Start"} ${type} debugger`}
                                                    onClick={() =>
                                                        isActive
                                                            ? stopDebugger()
                                                            : startDebugger(
                                                                  adapterId,
                                                              )
                                                    }
                                                    className="ml-1 flex cursor-pointer items-center gap-1 opacity-70 hover:opacity-100"
                                                >
                                                    {isActive ? (
                                                        <Square size={12} />
                                                    ) : (
                                                        <Play size={12} />
                                                    )}
                                                    <span>
                                                        {isActive
                                                            ? "Stop"
                                                            : "Start"}
                                                    </span>
                                                </button>
                                            )}
                                            {canInstall &&
                                                status?.state !==
                                                    "installed" && (
                                                    <button
                                                        type="button"
                                                        aria-label={`Install ${type} debugger adapter`}
                                                        disabled={
                                                            isInstalling ||
                                                            status?.state ===
                                                                "unsupported"
                                                        }
                                                        onClick={() =>
                                                            installAdapter(
                                                                adapterId,
                                                            )
                                                        }
                                                        className="ml-1 flex cursor-pointer items-center gap-1 opacity-70 hover:opacity-100 disabled:cursor-default disabled:opacity-35"
                                                    >
                                                        {isInstalling ? (
                                                            <LoaderCircle
                                                                size={12}
                                                                className="animate-spin"
                                                            />
                                                        ) : (
                                                            <Download
                                                                size={12}
                                                            />
                                                        )}
                                                        <span>Install</span>
                                                    </button>
                                                )}
                                        </div>
                                    );
                                })}
                            </div>
                            {debuggerTypes.includes("go") && (
                                <label className="mt-3 flex items-center gap-2 text-[11px] opacity-70">
                                    Go launch mode
                                    <select
                                        value={goMode}
                                        onChange={(event) =>
                                            setGoMode(
                                                event.target.value as
                                                    | "debug"
                                                    | "test"
                                                    | "exec",
                                            )
                                        }
                                        className="rounded border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] px-1.5 py-1 text-[11px]"
                                    >
                                        <option value="debug">debug</option>
                                        <option value="test">test</option>
                                        <option value="exec">exec</option>
                                    </select>
                                </label>
                            )}
                            {setupMessage && (
                                <div className="mt-3 text-[11px] opacity-65">
                                    {setupMessage}
                                </div>
                            )}
                        </div>
                        {!debuggerTypes.length && (
                            <div className="mt-3 text-[11px] opacity-55">
                                No debugger adapters are installed for this
                                workspace.
                            </div>
                        )}
                    </div>
                    <aside className="min-h-0 overflow-auto p-4">
                        <div className="text-[11px] uppercase tracking-[0.14em] opacity-45">
                            Breakpoints
                        </div>
                        {breakpoints.length ? (
                            breakpoints.map((breakpoint) => {
                                const status = session?.breakpoints.find(
                                    (candidate) =>
                                        candidate.filePath ===
                                            breakpoint.filePath &&
                                        candidate.lineNumber ===
                                            breakpoint.lineNumber,
                                );
                                return (
                                    <div
                                        key={`${breakpoint.filePath}:${breakpoint.lineNumber}`}
                                        title={status?.message ?? undefined}
                                        className="mt-2 flex items-center gap-2 text-[11px]"
                                    >
                                        <CircleDot
                                            size={12}
                                            className={`shrink-0 ${status?.verified ? "text-[var(--axon-success-foreground)]" : "text-[var(--axon-error-foreground)]"}`}
                                        />
                                        <span className="min-w-0 truncate">
                                            {breakpoint.filePath}
                                        </span>
                                        <span className="opacity-55">
                                            :{breakpoint.lineNumber}
                                        </span>
                                    </div>
                                );
                            })
                        ) : (
                            <div className="mt-3 text-[11px] opacity-55">
                                Click the gutter beside a line to add a
                                breakpoint.
                            </div>
                        )}
                        {activeFilePath && (
                            <div className="mt-6 border-t border-[var(--axon-panel-border)] pt-3 text-[10px] opacity-45">
                                Active file: {activeFilePath}
                            </div>
                        )}
                        {session && (
                            <div className="mt-6 border-t border-[var(--axon-panel-border)] pt-3">
                                <div className="flex items-center justify-between">
                                    <div className="text-[11px] uppercase tracking-[0.14em] opacity-45">
                                        {session.state} · Threads
                                    </div>
                                    <div className="flex gap-1">
                                        <button
                                            type="button"
                                            aria-label="Continue"
                                            onClick={() =>
                                                sendDebuggerRequest(
                                                    "continue",
                                                    {
                                                        threadId:
                                                            session.currentThreadId ??
                                                            session.threads[0]
                                                                ?.id,
                                                    },
                                                )
                                            }
                                            className="cursor-pointer opacity-65 hover:opacity-100"
                                        >
                                            <Play size={12} />
                                        </button>
                                        <button
                                            type="button"
                                            aria-label="Step over"
                                            onClick={() =>
                                                sendDebuggerRequest("next", {
                                                    threadId:
                                                        session.currentThreadId ??
                                                        session.threads[0]?.id,
                                                })
                                            }
                                            className="cursor-pointer opacity-65 hover:opacity-100"
                                        >
                                            <SkipForward size={12} />
                                        </button>
                                        <button
                                            type="button"
                                            aria-label="Step out"
                                            onClick={() =>
                                                sendDebuggerRequest("stepOut", {
                                                    threadId:
                                                        session.currentThreadId ??
                                                        session.threads[0]?.id,
                                                })
                                            }
                                            className="cursor-pointer opacity-65 hover:opacity-100"
                                        >
                                            <SkipBack size={12} />
                                        </button>
                                    </div>
                                </div>
                                {session.threads.map((thread) => (
                                    <div
                                        key={thread.id}
                                        className="mt-2 text-[11px]"
                                    >
                                        {thread.name}
                                    </div>
                                ))}
                                <div className="mt-4 text-[11px] uppercase tracking-[0.14em] opacity-45">
                                    Stack
                                </div>
                                {session.stackFrames.map((frame) => (
                                    <button
                                        type="button"
                                        key={frame.id}
                                        onClick={() =>
                                            void window.axon
                                                .selectDebuggerFrame(
                                                    session.sessionId,
                                                    frame.id,
                                                )
                                                .then(setSession)
                                        }
                                        className={`mt-2 block w-full truncate text-left text-[11px] ${session.currentFrameId === frame.id ? "text-[var(--axon-syntax-function)]" : ""}`}
                                    >
                                        {frame.name}
                                        {frame.filePath &&
                                            ` · ${frame.filePath}:${frame.lineNumber ?? "?"}`}
                                    </button>
                                ))}
                                <div className="mt-4 text-[11px] uppercase tracking-[0.14em] opacity-45">
                                    Variables
                                </div>
                                {session.variables.map((variable) => (
                                    <div
                                        key={variable.name}
                                        className="mt-2 truncate text-[11px]"
                                    >
                                        <span className="opacity-65">
                                            {variable.name}
                                        </span>{" "}
                                        = {variable.value}
                                    </div>
                                ))}
                                <div className="mt-4 text-[11px] uppercase tracking-[0.14em] opacity-45">
                                    Watch
                                </div>
                                <div className="mt-2 flex gap-1">
                                    <input
                                        value={watchExpression}
                                        onChange={(event) =>
                                            setWatchExpression(
                                                event.target.value,
                                            )
                                        }
                                        onKeyDown={(event) =>
                                            event.key === "Enter" &&
                                            evaluateWatch()
                                        }
                                        placeholder="Expression"
                                        className="min-w-0 flex-1 rounded border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] px-1.5 py-1 text-[11px] outline-none"
                                    />
                                    <button
                                        type="button"
                                        onClick={evaluateWatch}
                                        className="cursor-pointer rounded border border-[var(--axon-panel-border)] px-1.5 py-1 text-[10px] opacity-70 hover:opacity-100"
                                    >
                                        Eval
                                    </button>
                                </div>
                                {watchResult && (
                                    <div className="mt-2 truncate text-[11px] opacity-70">
                                        {watchResult}
                                    </div>
                                )}
                                <div className="mt-4 text-[11px] uppercase tracking-[0.14em] opacity-45">
                                    Debug Console
                                </div>
                                {session.console.map((entry, index) => (
                                    <div
                                        key={`${entry.category}:${index}`}
                                        className="mt-2 whitespace-pre-wrap text-[11px] opacity-70"
                                    >
                                        {entry.output}
                                    </div>
                                ))}
                            </div>
                        )}
                    </aside>
                </div>
            </section>
        </div>
    );
}
