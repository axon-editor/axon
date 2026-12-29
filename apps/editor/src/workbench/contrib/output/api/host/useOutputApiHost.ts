/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import type {
    OutputEntry,
    OutputLevel,
} from "@axon/output-api";
import type {
    OutputApiHostRequest,
    OutputApiHostResult,
} from "@axon-editor/shared/output/extensionApi/outputApi";

interface UseOutputApiHostOptions {
    appendOutput: (
        source: string,
        message: string,
        level?: OutputLevel,
    ) => void;
    outputEntries: OutputEntry[];
    setBottomPanelOpen: (open: boolean) => void;
    setBottomPanelTab: (tab: "output") => void;
    setTerminalOpen: (open: boolean) => void;
}

export const useOutputApiHost = ({
    appendOutput,
    outputEntries,
    setBottomPanelOpen,
    setBottomPanelTab,
    setTerminalOpen,
}: UseOutputApiHostOptions) => {
    const handleRequest = useCallback(
        async (request: OutputApiHostRequest) => {
            const respond = (result: OutputApiHostResult) => {
                // Main holds the extension promise open until this request id is
                // acknowledged, so every branch must report a result explicitly.
                window.axon.reportOutputApiResult(request.requestId, result);
            };
            const fail = (message: string) => respond({ ok: false, message });

            if (request.operation === "append") {
                const extensionId = request.extensionId.trim();
                if (!extensionId) {
                    fail("Extension id is required.");
                    return;
                }
                if (request.request.message.trim().length === 0) {
                    fail("Output message is required.");
                    return;
                }
                appendOutput(
                    extensionId,
                    request.request.message,
                    request.request.level ?? "info",
                );
                respond({
                    ok: true,
                    message: "Appended output entry.",
                });
                return;
            }

            if (request.operation === "get") {
                const limit = request.request.limit;
                const entries =
                    limit === undefined
                        ? [...outputEntries]
                        : outputEntries.slice(-limit);
                respond({
                    ok: true,
                    message: "Read output entries.",
                    entries,
                });
                return;
            }

            // Match the Open Output command so extension-initiated opens land on
            // the same bottom panel tab and leave terminal tabs closed.
            setBottomPanelTab("output");
            setBottomPanelOpen(true);
            setTerminalOpen(false);
            respond({
                ok: true,
                message: "Opened Output panel.",
            });
        },
        [
            appendOutput,
            outputEntries,
            setBottomPanelOpen,
            setBottomPanelTab,
            setTerminalOpen,
        ],
    );

    useEffect(() => {
        const cleanup = window.axon.onOutputApiRequest((request) => {
            // Keep the IPC listener synchronous while output operations report
            // their acknowledgement on the next microtask.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);
};
