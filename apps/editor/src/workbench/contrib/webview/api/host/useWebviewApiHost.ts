/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import type {
    WebviewApiHostRequest,
    WebviewApiHostResult,
} from "@axon-editor/shared/webview/extensionApi/webviewApi";

interface UseWebviewApiHostOptions {
    handleOpenExtensionWebview: (extensionId: string) => void;
}

const ELECTRON_INVOKE_PREFIX =
    /^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/;

const formatWebviewError = (error: unknown, fallback: string) => {
    const message = error instanceof Error ? error.message : fallback;
    return message.replace(ELECTRON_INVOKE_PREFIX, "");
};

export const useWebviewApiHost = ({
    handleOpenExtensionWebview,
}: UseWebviewApiHostOptions) => {
    const handleRequest = useCallback(
        async (request: WebviewApiHostRequest) => {
            const respond = (result: WebviewApiHostResult) => {
                // Main holds the extension promise open until this request id is
                // acknowledged, so every branch must report a result explicitly.
                window.axon.reportWebviewApiResult(request.requestId, result);
            };
            const extensionId = request.extensionId.trim();
            if (!extensionId) {
                respond({ ok: false, message: "Extension id is required." });
                return;
            }
            try {
                // Reuse the existing target lookup so disabled extensions and
                // packages without a webview folder fail before a tab is created.
                // The URL and access token stay inside the renderer webview host.
                const target =
                    await window.axon.getExtensionWebviewTarget(extensionId);
                if (!target.ok || !target.target) {
                    respond({
                        ok: false,
                        message:
                            target.message ??
                            "Extension webview is not available.",
                    });
                    return;
                }
                handleOpenExtensionWebview(target.target.extensionId);
                respond({
                    ok: true,
                    message: "Opened extension webview.",
                });
            } catch (error) {
                respond({
                    ok: false,
                    message: formatWebviewError(
                        error,
                        "Failed to open extension webview.",
                    ),
                });
            }
        },
        [handleOpenExtensionWebview],
    );

    useEffect(() => {
        const cleanup = window.axon.onWebviewApiRequest((request) => {
            // Keep the IPC listener synchronous while target lookup and tab
            // placement report their acknowledgement later.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);
};
