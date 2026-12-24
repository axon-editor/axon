/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Coordinates fallback TypeScript and Go project scans for the workspace.
// LSP diagnostics stay in their own cache while these process scans run in the
// background. The hook owns debounce timers and request invalidation so folder
// switches, saves, and manual refreshes cannot race stale results into
// Problems.
import {
    useCallback,
    useEffect,
    useRef,
    type Dispatch,
    type SetStateAction,
} from "react";
import {
    capDiagnostics,
    MAX_PROJECT_DIAGNOSTICS,
} from "@axon-builtin-problems/lib/diagnosticCache";
import { type EditorDiagnostic } from "@axon-builtin-problems/lib/diagnostics";

const PROJECT_DIAGNOSTICS_SAVE_DELAY_MS = 1_200;

type AppendOutput = (
    source: string,
    message: string,
    level?: "info" | "success" | "warning" | "error",
) => void;

interface Options {
    appendOutput: AppendOutput;
    folderPath: string | null;
    lspEnabled: boolean;
    setProjectDiagnostics: Dispatch<SetStateAction<EditorDiagnostic[]>>;
    settingsHydrated: boolean;
    workspaceTrusted: boolean;
}

interface Result {
    refreshProjectDiagnostics: () => Promise<void>;
    scheduleProjectDiagnostics: () => void;
}

export const useProjectDiagnostics = ({
    appendOutput,
    folderPath,
    lspEnabled,
    setProjectDiagnostics,
    settingsHydrated,
    workspaceTrusted,
}: Options): Result => {
    const requestRef = useRef(0);
    const timerRef = useRef<number | null>(null);

    // Project diagnostics run the built-in TypeScript and Go fallback scanners.
    // They must never clear the LSP cache first: language servers remain the
    // source of truth for open and indexed files, and wiping their entries made
    // Problems briefly empty every time a save triggered this scan.
    const runProjectDiagnostics = useCallback(
        async (announce: boolean) => {
            if (!folderPath) {
                if (announce) {
                    appendOutput(
                        "diagnostics",
                        "Skipped project diagnostics: no workspace.",
                    );
                }
                return;
            }

            const requestedFolderPath = folderPath;
            const requestId = requestRef.current + 1;
            requestRef.current = requestId;
            if (announce) appendOutput("diagnostics", `Checking ${folderPath}`);

            // Pull-capable language servers can scan the whole workspace themselves.
            // Trigger that alongside the fallback process scan so results converge
            // without one path waiting for the other.
            if (window.axon.refreshLanguageServerDiagnostics) {
                void window.axon
                    .refreshLanguageServerDiagnostics(requestedFolderPath)
                    .catch((error) => {
                        console.error(
                            "failed to refresh LSP diagnostics:",
                            error,
                        );
                    });
            }

            try {
                const nextDiagnostics =
                    await window.axon.getProjectDiagnostics(
                        requestedFolderPath,
                    );
                // Folder switches and newer refreshes bump the request id. Dropping a
                // stale result here keeps the previous workspace's errors from
                // repainting after the files have already changed.
                if (requestId !== requestRef.current) return;
                setProjectDiagnostics(
                    capDiagnostics(nextDiagnostics, MAX_PROJECT_DIAGNOSTICS),
                );
                if (announce) {
                    appendOutput(
                        "diagnostics",
                        nextDiagnostics.length === 0
                            ? "Project diagnostics completed with no errors."
                            : `Project diagnostics found ${nextDiagnostics.length} issue${nextDiagnostics.length === 1 ? "" : "s"}.`,
                        nextDiagnostics.length === 0 ? "success" : "warning",
                    );
                }
            } catch (err) {
                if (requestId !== requestRef.current) return;
                console.error("failed to load project diagnostics:", err);
                appendOutput(
                    "diagnostics",
                    "Project diagnostics failed.",
                    "error",
                );
                setProjectDiagnostics([]);
            }
        },
        [appendOutput, folderPath, setProjectDiagnostics],
    );

    const refreshProjectDiagnostics = useCallback(async () => {
        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
        }
        await runProjectDiagnostics(true);
    }, [runProjectDiagnostics]);

    const scheduleProjectDiagnostics = useCallback(() => {
        if (!folderPath) return;
        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
            timerRef.current = null;
            void runProjectDiagnostics(false);
        }, PROJECT_DIAGNOSTICS_SAVE_DELAY_MS);
    }, [folderPath, runProjectDiagnostics]);

    // Cancel pending scans and invalidate in-flight results whenever the
    // workspace changes. A single pending timer is enough because the latest
    // folder's scan supersedes any earlier save burst.
    useEffect(() => {
        requestRef.current += 1;
        setProjectDiagnostics([]);
        return () => {
            if (timerRef.current !== null) {
                window.clearTimeout(timerRef.current);
                timerRef.current = null;
            }
        };
    }, [folderPath, setProjectDiagnostics]);

    // Give a trusted workspace one debounced project pass after it opens. Large
    // repositories still get the TypeScript and Go fallback scanners without
    // running them in the middle of workspace restore or before settings load.
    useEffect(() => {
        if (
            !folderPath ||
            !settingsHydrated ||
            !workspaceTrusted ||
            !lspEnabled
        ) {
            return;
        }
        scheduleProjectDiagnostics();
    }, [
        folderPath,
        lspEnabled,
        scheduleProjectDiagnostics,
        settingsHydrated,
        workspaceTrusted,
    ]);

    return {
        refreshProjectDiagnostics,
        scheduleProjectDiagnostics,
    };
};
