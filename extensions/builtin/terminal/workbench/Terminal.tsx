/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Renders the bottom terminal panel and keeps terminal sessions independent
// from panel visibility. Hiding the panel should behave like minimizing it:
// shells keep running, scrollback stays in place, and only an explicit tab
// close tears down the websocket and PTY session.
//
// This file is the wiring layer: session state, visibility, and the frame
// markup. Header chrome lives in ./components/TerminalHeader, the docked
// height drag in ./hooks/usePanelHeightResize, and the dedicated terminal
// window handshake in ./hooks/useTerminalWindowBridge. The floating flag
// means "the OS terminal window is open": the docked panel stays mounted
// behind a dock notice so its xterm buffers survive the move, and float opens
// or docks the window rather than moving the panel itself.
import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import "@xterm/xterm/css/xterm.css";
import "./styles/terminalSuggestion.css";
import type {
    EditorSettings,
    TerminalSettings,
} from "@axon-editor/shared/core/settings";
import type { TerminalWindowHandoff } from "@axon-editor/shared/terminal/terminalWindow";
import {
    type BottomPanelTab,
    type OutputEntry,
} from "@axon-editor/platform/panel/bottomPanel";
import { type ResolvedThemeTokens } from "@axon-editor/renderer/shared/lib/theme/themeTokens";
import { BottomPanelContent } from "./components/BottomPanel";
import FloatingDockNotice from "./components/FloatingDockNotice";
import TerminalHeader from "./components/TerminalHeader";
import { type TerminalWorkbenchContribution } from "./lib/contribution";
import { getTerminalOptions } from "@axon-editor/platform/terminal/theme/terminalTheme";
import { getFolderName } from "@axon-editor/platform/terminal/protocol/terminalProtocol";
import { usePanelHeightResize } from "./hooks/usePanelHeightResize";
import { useTerminalSessionManager } from "./hooks/useTerminalSessionManager";
import { useTerminalWindowBridge } from "./hooks/useTerminalWindowBridge";
import { useZoomedPanelEscape } from "./hooks/useZoomedPanelEscape";
import { useTerminalApiHost } from "./api/host/useTerminalApiHost";

interface Props {
    open: boolean;
    createNonce: number;
    createWorkingDirectory?: string | null;
    editorSettings: EditorSettings;
    terminalSettings: TerminalSettings;
    terminalColors: Readonly<Record<string, string>>;
    themeTokens: ResolvedThemeTokens;
    workingDirectory: string | null;
    activePanelTab: "terminal" | BottomPanelTab;
    outputEntries: OutputEntry[];
    contribution: TerminalWorkbenchContribution;
    onActivePanelTabChange: (tab: "terminal" | BottomPanelTab) => void;
    onClearOutput: () => void;
    onHide: () => void;
    // A zoomed panel owns the whole editor column while its glass surface stays
    // translucent, so the layout needs to know when the chrome behind it has to
    // step aside.
    onZoomChange?: (zoomed: boolean) => void;
    floatingNotice?: ReactNode;
    nativeControlInset?: {
        start: number;
        end: number;
    };
    // Terminal-as-window mode. The surface fills a dedicated Electron window that
    // owns its OS chrome, adopts the handed-off sessions as its initial state,
    // and reports its live snapshot back through onWindowStateRef when the window
    // asks to dock. The docked height drag and the editor's window bridge are
    // both inert here.
    windowed?: boolean;
    adoptHandoff?: TerminalWindowHandoff | null;
    onWindowDock?: () => void;
    onWindowHide?: () => void;
    onWindowStateRef?: (getState: () => TerminalWindowHandoff | null) => void;
}

export default function Terminal({
    open,
    createNonce,
    createWorkingDirectory,
    editorSettings,
    terminalSettings,
    terminalColors,
    themeTokens,
    workingDirectory,
    activePanelTab,
    outputEntries,
    contribution,
    onActivePanelTabChange,
    onClearOutput,
    onHide,
    onZoomChange,
    floatingNotice,
    nativeControlInset = { start: 0, end: 0 },
    windowed = false,
    adoptHandoff,
    onWindowDock,
    onWindowHide,
    onWindowStateRef,
}: Props) {
    const terminalTitle = useMemo(
        () => getFolderName(workingDirectory),
        [workingDirectory],
    );
    const terminalOptions = useMemo(
        () => getTerminalOptions(editorSettings, themeTokens, terminalColors),
        [editorSettings, terminalColors, themeTokens],
    );
    const windowedMode = windowed === true;
    const panelOpen = windowedMode
        ? true
        : open || activePanelTab !== "terminal";
    const terminalVisible = windowedMode
        ? true
        : open && activePanelTab === "terminal";
    const terminalApiDecodersRef = useRef(new Map<string, TextDecoder>());
    const showTerminal = useCallback(() => {
        onActivePanelTabChange("terminal");
    }, [onActivePanelTabChange]);
    const handleTerminalSessionData = useCallback(
        (sessionId: string, data: string | ArrayBuffer) => {
            if (typeof data === "string") {
                if (data.length > 0) {
                    window.axon.reportTerminalApiEvent({
                        event: "data",
                        sessionId,
                        data,
                    });
                }
                return;
            }
            // Binary frames can split a UTF-8 sequence across chunks. Keep one
            // streaming decoder per session so extension listeners receive the same
            // text that xterm parses instead of replacement characters at boundaries.
            let decoder = terminalApiDecodersRef.current.get(sessionId);
            if (!decoder) {
                decoder = new TextDecoder();
                terminalApiDecodersRef.current.set(sessionId, decoder);
            }
            const text = decoder.decode(new Uint8Array(data), { stream: true });
            if (text.length > 0) {
                window.axon.reportTerminalApiEvent({
                    event: "data",
                    sessionId,
                    data: text,
                });
            }
        },
        [],
    );
    const handleTerminalSessionExit = useCallback(
        (sessionId: string, exitCode: number | null) => {
            const decoder = terminalApiDecodersRef.current.get(sessionId);
            if (decoder) {
                // Flush any buffered UTF-8 tail before reporting exit so the final
                // partial character is not lost from the extension event stream.
                const tail = decoder.decode();
                terminalApiDecodersRef.current.delete(sessionId);
                if (tail.length > 0) {
                    window.axon.reportTerminalApiEvent({
                        event: "data",
                        sessionId,
                        data: tail,
                    });
                }
            }
            window.axon.reportTerminalApiEvent({
                event: "exit",
                sessionId,
                exitCode,
            });
        },
        [],
    );
    const {
        activeTabId,
        attachContainer,
        closeTab,
        createExtensionSession,
        createTab,
        floating,
        killExtensionSession,
        listExtensionSessions,
        parkSessions,
        reorderTabs,
        resizeActiveTerminal,
        resizeExtensionSession,
        resumeSessions,
        sendExtensionInput,
        serializeWindowSnapshot,
        setActiveTabId,
        setFloating,
        setZoomed,
        tabs,
        zoomed,
    } = useTerminalSessionManager({
        activePanelTab,
        commandSuggestions: terminalSettings.commandSuggestions,
        createNonce,
        createWorkingDirectory,
        gpuAcceleration: terminalSettings.gpuAcceleration,
        open,
        terminalOptions,
        terminalVisible,
        windowed,
        adoptHandoff,
        workingDirectory,
        onHide,
        onSessionData: handleTerminalSessionData,
        onSessionExit: handleTerminalSessionExit,
    });

    useTerminalApiHost({
        folderPath: workingDirectory,
        createSession: createExtensionSession,
        sendInput: sendExtensionInput,
        resize: resizeExtensionSession,
        kill: killExtensionSession,
        list: listExtensionSessions,
        onShowTerminal: showTerminal,
    });

    useZoomedPanelEscape(zoomed, setZoomed);

    // Reported on every change so the button, the Escape key and a tab switch all
    // keep the column marker in sync with what the panel actually covers.
    useEffect(() => {
        onZoomChange?.(zoomed);
    }, [onZoomChange, zoomed]);

    // A panel that unmounts while zoomed never reports the exit on its own, and
    // the editor would stay hidden until the next zoom toggle.
    useEffect(() => {
        return () => onZoomChange?.(false);
    }, [onZoomChange]);

    const { height, handleResizeStart } = usePanelHeightResize({
        floating,
        zoomed,
    });
    const { dockTerminalWindow, hideTerminalWindow, toggleTerminalWindow } =
        useTerminalWindowBridge({
            enabled: !windowedMode,
            open,
            floating,
            setFloating,
            onHide,
            parkSessions,
            resumeSessions,
            serializeSnapshot: serializeWindowSnapshot,
        });

    const handleHide = useCallback(() => {
        if (windowedMode) {
            onWindowHide?.();
            return;
        }
        if (floating) {
            // With the OS window open the panel's hide button is a handoff request:
            // dock the window back and keep the editor panel hidden.
            hideTerminalWindow();
            return;
        }
        setZoomed(false);
        onHide();
    }, [
        floating,
        hideTerminalWindow,
        onHide,
        onWindowHide,
        setZoomed,
        windowedMode,
    ]);

    const handleWindowDock = useCallback(() => {
        if (!windowedMode) return;
        onWindowDock?.();
    }, [onWindowDock, windowedMode]);

    const serializeGetterRef = useRef<() => TerminalWindowHandoff | null>(
        () => null,
    );
    serializeGetterRef.current = serializeWindowSnapshot;
    useEffect(() => {
        onWindowStateRef?.(() => serializeGetterRef.current());
    }, [onWindowStateRef]);

    const handleZoomToggle = useCallback(() => {
        setZoomed((currentZoomed) => !currentZoomed);
    }, [setZoomed]);

    const handleTabSelect = useCallback(
        (id: string) => {
            setActiveTabId(id);
            onActivePanelTabChange("terminal");
        },
        [onActivePanelTabChange, setActiveTabId],
    );

    const handleNewTab = useCallback(() => {
        onActivePanelTabChange("terminal");
        createTab();
    }, [createTab, onActivePanelTabChange]);

    // Dock/float/zoom swaps move the xterm container without a resize event on
    // it, so the fit has to be re-run by hand on every geometry change or the
    // shell keeps painting for the old box. floating is a dependency because the
    // parser hides the xterm body while the window owns the terminal, and coming
    // back after a dock needs a fresh fit against the restored panel size.
    useEffect(() => {
        if (!terminalVisible) return;
        resizeActiveTerminal();
    }, [floating, height, resizeActiveTerminal, terminalVisible, zoomed]);

    // The windowed surface always renders: an empty terminal is a valid window
    // with a + button, and the docked panel's null-out only applies in the editor.
    if (!windowedMode && !panelOpen && tabs.length === 0) return null;

    // While the OS window owns the terminal the panel collapses to the dock
    // notice bar and the header/body below are display:none, not unmounted: the
    // xterm instances must survive so resume replays only the floating delta.
    const terminalInWindow =
        floating && !windowedMode && activePanelTab === "terminal";

    return (
        <div
            className={`${panelOpen ? "flex" : "hidden"} ${
                windowedMode
                    ? "absolute inset-0 z-0"
                    : zoomed
                      ? "absolute inset-0 z-30"
                      : "relative z-10 shrink-0 border-t"
            } flex-col`}
            style={{
                height: windowedMode
                    ? "100%"
                    : zoomed
                      ? "100%"
                      : terminalInWindow
                        ? "auto"
                        : `${height}px`,
                background: terminalOptions.surfaceBackground,
                color: terminalOptions.theme.foreground,
                borderColor: "var(--axon-panel-border)",
            }}
        >
            {terminalInWindow && (
                <FloatingDockNotice onDock={dockTerminalWindow}>
                    {floatingNotice}
                </FloatingDockNotice>
            )}
            <div className={terminalInWindow ? "hidden" : "contents"}>
                {!windowedMode && (
                    <div
                        onPointerDown={handleResizeStart}
                        className={`absolute left-0 right-0 top-0 z-30 h-1 ${
                            zoomed || floating
                                ? "pointer-events-none"
                                : "group cursor-row-resize"
                        }`}
                        aria-hidden="true"
                    >
                        <div
                            className={`pointer-events-none absolute inset-x-0 top-0 h-px transition-colors ${
                                zoomed || floating
                                    ? ""
                                    : "group-hover:bg-[#80c8e0]/60"
                            }`}
                        />
                    </div>
                )}
                <TerminalHeader
                    activePanelTab={activePanelTab}
                    contribution={contribution}
                    terminalTitle={terminalTitle}
                    floating={floating}
                    zoomed={zoomed}
                    windowed={windowedMode}
                    nativeControlInset={nativeControlInset}
                    tabs={tabs}
                    activeTabId={activeTabId}
                    onTabSelect={handleTabSelect}
                    onTabClose={closeTab}
                    onTabReorder={reorderTabs}
                    onNewTab={handleNewTab}
                    onClearOutput={onClearOutput}
                    onZoomToggle={handleZoomToggle}
                    onFloatingToggle={
                        windowedMode ? handleWindowDock : toggleTerminalWindow
                    }
                    onHide={handleHide}
                />

                <div className="relative z-0 flex-1 overflow-hidden px-2 py-1">
                    {activePanelTab !== "terminal" && (
                        <BottomPanelContent
                            activeTab={activePanelTab}
                            outputEntries={outputEntries}
                        />
                    )}
                    {tabs.map((tab) => (
                        <div
                            key={tab.id}
                            ref={(node) => attachContainer(tab.id, node)}
                            className={`h-full w-full overflow-hidden ${
                                activePanelTab === "terminal" &&
                                tab.id === activeTabId
                                    ? "block"
                                    : "hidden"
                            }`}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}
