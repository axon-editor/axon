/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import type {
    ToastApiHostRequest,
    ToastApiHostResult,
} from "@axon-editor/shared/toast/extensionApi/toastApi";
import { dismissToast, showToast } from "../../state/toastStore";

export const useToastApiHost = () => {
    const handleRequest = useCallback(async (request: ToastApiHostRequest) => {
        const respond = (result: ToastApiHostResult) => {
            // Main holds the extension promise open until this request id is
            // acknowledged, so every branch has to report a result explicitly.
            window.axon.reportToastApiResult(request.requestId, result);
        };
        const extensionId = request.extensionId.trim();
        if (!extensionId) {
            respond({ ok: false, message: "Extension id is required." });
            return;
        }
        const id = request.request.id.trim();
        if (!id) {
            respond({ ok: false, message: "Toast id is required." });
            return;
        }
        if (request.operation === "dismiss") {
            dismissToast(id);
            respond({ ok: true, message: "Dismissed toast." });
            return;
        }
        if (request.request.message.trim().length === 0) {
            respond({ ok: false, message: "Toast message is required." });
            return;
        }
        showToast(request.request);
        respond({ ok: true, message: "Showed toast." });
    }, []);

    useEffect(() => {
        const cleanup = window.axon.onToastApiRequest((request) => {
            // Keep the IPC listener synchronous while toast operations report
            // their acknowledgement on the next microtask.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);
};
