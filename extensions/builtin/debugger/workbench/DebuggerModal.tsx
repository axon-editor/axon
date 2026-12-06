/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Bug, CircleDot, Download, LoaderCircle, Play, X } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  DebuggerAdapterId,
  DebuggerAdapterStatus,
} from "@axon-editor/shared/editor/debugging/debugger";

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
  const [adapterStatuses, setAdapterStatuses] = useState<DebuggerAdapterStatus[]>([]);
  const [installingType, setInstallingType] = useState<DebuggerAdapterId | null>(null);
  const [setupMessage, setSetupMessage] = useState<string | null>(null);

  useEffect(() => {
    void window.axon.listDebuggerAdapters().then(setAdapterStatuses);
  }, []);

  const installAdapter = (id: DebuggerAdapterId) => {
    setInstallingType(id);
    setSetupMessage(null);
    void window.axon.installDebuggerAdapter(id).then((result) => {
      setSetupMessage(result.message);
      return window.axon.listDebuggerAdapters();
    }).then(setAdapterStatuses).finally(() => setInstallingType(null));
  };

  useEffect(() => {
    const handleBreakpointChanged = (event: Event) => {
      const detail = (event as CustomEvent<Breakpoint & { enabled: boolean }>).detail;
      setBreakpoints((current) => {
        const existing = current.filter(
          (breakpoint) =>
            breakpoint.filePath !== detail.filePath ||
            breakpoint.lineNumber !== detail.lineNumber,
        );
        return detail.enabled
          ? [...existing, { filePath: detail.filePath, lineNumber: detail.lineNumber }]
          : existing;
      });
    };

    window.addEventListener("axon:debugBreakpointChanged", handleBreakpointChanged);
    return () =>
      window.removeEventListener("axon:debugBreakpointChanged", handleBreakpointChanged);
  }, []);

  return (
    <div className="axon-modal-overlay fixed inset-0 z-[80] flex items-center justify-center bg-black/35 p-8" onMouseDown={onClose}>
      <section className="flex h-[min(620px,calc(100vh-4rem))] w-[min(900px,calc(100vw-4rem))] flex-col overflow-hidden rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
        <header className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--axon-panel-border)] px-4">
          <div className="flex items-center gap-2 text-[12px] text-[var(--axon-editor-foreground)]"><Bug size={14} className="text-[var(--axon-syntax-function)]" /> Debugger</div>
          <button type="button" aria-label="Close debugger" onClick={onClose} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded opacity-55 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"><X size={14} /></button>
        </header>
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_18rem]">
          <div className="border-r border-[var(--axon-panel-border)] p-5">
            <div className="text-[11px] uppercase tracking-[0.14em] opacity-45">Run and Debug</div>
            <div className="mt-3 rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] p-4">
              <div className="text-[13px] text-[var(--axon-editor-foreground)]">Debug adapter ready</div>
              <div className="mt-1 text-[11px] leading-5 opacity-55">Breakpoints are active in the editor. Choose a contributed adapter when launch configuration support is available.</div>
              <div className="mt-4 flex flex-wrap gap-2">
                {debuggerTypes.map((type) => {
                  const status = adapterStatuses.find((candidate) => candidate.id === type);
                  const adapterId = type as DebuggerAdapterId;
                  const isInstalling = installingType === adapterId;
                  return <div key={type} className="flex items-center gap-1.5 rounded border border-[var(--axon-panel-border)] px-2 py-1.5 text-[11px]"><Play size={12} className="opacity-45" /><span>{status?.label ?? type}</span><span className="opacity-50">{status?.state ?? "checking"}</span>{status?.state !== "installed" && <button type="button" aria-label={`Install ${type} debugger adapter`} disabled={isInstalling || status?.state === "unsupported"} onClick={() => installAdapter(adapterId)} className="ml-1 flex cursor-pointer items-center gap-1 opacity-70 hover:opacity-100 disabled:cursor-default disabled:opacity-35">{isInstalling ? <LoaderCircle size={12} className="animate-spin" /> : <Download size={12} />}<span>Install</span></button>}</div>;
                })}
              </div>
              {setupMessage && <div className="mt-3 text-[11px] opacity-65">{setupMessage}</div>}
            </div>
            {!debuggerTypes.length && <div className="mt-3 text-[11px] opacity-55">No debugger adapters are installed for this workspace.</div>}
          </div>
          <aside className="min-h-0 overflow-auto p-4">
            <div className="text-[11px] uppercase tracking-[0.14em] opacity-45">Breakpoints</div>
            {breakpoints.length ? breakpoints.map((breakpoint) => <div key={`${breakpoint.filePath}:${breakpoint.lineNumber}`} className="mt-2 flex items-center gap-2 text-[11px]"><CircleDot size={12} className="shrink-0 text-[var(--axon-error-foreground)]" /><span className="min-w-0 truncate">{breakpoint.filePath}</span><span className="opacity-55">:{breakpoint.lineNumber}</span></div>) : <div className="mt-3 text-[11px] opacity-55">Click the gutter beside a line to add a breakpoint.</div>}
            {activeFilePath && <div className="mt-6 border-t border-[var(--axon-panel-border)] pt-3 text-[10px] opacity-45">Active file: {activeFilePath}</div>}
          </aside>
        </div>
      </section>
    </div>
  );
}
