/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ToastRegistry } from "@axon/toast-api";
import { getToastHost } from "../../../../../api/toast/host/toastHost";

export const createToastCapability = (
    extensionId: string,
    currentRendererId: () => number | null,
): ToastRegistry => ({
    async show(request) {
        const toastHost = getToastHost();
        if (!toastHost) {
            return {
                ok: false,
                message: "The toast host is not configured.",
            };
        }
        return toastHost.show(currentRendererId(), extensionId, request);
    },
    async dismiss(request) {
        const toastHost = getToastHost();
        if (!toastHost) {
            return {
                ok: false,
                message: "The toast host is not configured.",
            };
        }
        return toastHost.dismiss(currentRendererId(), extensionId, request);
    },
});
