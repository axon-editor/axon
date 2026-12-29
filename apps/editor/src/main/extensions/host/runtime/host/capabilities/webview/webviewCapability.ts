/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { WebviewRegistry } from "@axon/webview-api";
import { getWebviewHost } from "../../../../../api/webview/host/webviewHost";

export const createWebviewCapability = (
    extensionId: string,
    currentRendererId: () => number | null,
): WebviewRegistry => ({
    async open() {
        const webviewHost = getWebviewHost();
        if (!webviewHost) {
            return {
                ok: false,
                message: "The webview host is not configured.",
            };
        }
        // The runtime capability pins the calling extension id so an extension
        // can only open its own packaged webview surface.
        return webviewHost.open(currentRendererId(), extensionId);
    },
});
