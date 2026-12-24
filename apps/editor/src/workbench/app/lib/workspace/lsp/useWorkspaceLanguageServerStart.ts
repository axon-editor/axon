/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Starts marker-matched language servers as soon as a trusted workspace loads.
// Pull-capable servers need this early start to populate diagnostics for files
// the user has not opened yet, and the active-file warmup remains the fallback
// for loose files whose language markers are absent at the workspace root.
import { useEffect } from "react";

type AppendOutput = (
    source: string,
    message: string,
    level?: "info" | "success" | "warning" | "error",
) => void;

interface Options {
    appendOutput: AppendOutput;
    folderPath: string | null;
    lspEnabled: boolean;
    workspaceTrusted: boolean;
}

export const useWorkspaceLanguageServerStart = ({
    appendOutput,
    folderPath,
    lspEnabled,
    workspaceTrusted,
}: Options) => {
    useEffect(() => {
        if (!folderPath || !lspEnabled || !workspaceTrusted) return;
        if (!window.axon.startLanguageServers) return;

        let cancelled = false;
        void window.axon
            .startLanguageServers(folderPath)
            .then((result) => {
                if (cancelled) return;
                // Empty marker matches are normal for a bare workspace with no active
                // file. Skip the output line so opening an empty folder stays quiet.
                if (result.message.startsWith("No relevant language server"))
                    return;
                appendOutput(
                    "lsp",
                    result.message,
                    result.ok ? "success" : "warning",
                );
            })
            .catch((error) => {
                if (cancelled) return;
                appendOutput(
                    "lsp",
                    error instanceof Error
                        ? error.message
                        : "Failed to start language servers.",
                    "error",
                );
            });

        return () => {
            cancelled = true;
        };
    }, [appendOutput, folderPath, lspEnabled, workspaceTrusted]);
};
