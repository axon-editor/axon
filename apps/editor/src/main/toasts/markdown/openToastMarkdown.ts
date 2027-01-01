/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ToastOpenMarkdownResult } from "../../../shared/toast/extensionApi/toastApi";
import { normalizeToastOpenMarkdownRequest } from "../../extensions/api/toast/model/toastApiNormalizers";
import { getExtensionPreviewHost } from "../../extensions/host/preview/previewHost";
import { fetchRemoteToastMarkdown } from "./fetchRemoteToastMarkdown";

export const openToastMarkdown = async (
    rendererId: number,
    rawRequest: unknown,
): Promise<ToastOpenMarkdownResult> => {
    const normalized = normalizeToastOpenMarkdownRequest(rawRequest);
    if (!normalized.ok) {
        return { ok: false, message: normalized.message };
    }
    const previewHost = getExtensionPreviewHost();
    if (!previewHost) {
        return {
            ok: false,
            message: "The preview host is not configured.",
        };
    }
    const fetched = await fetchRemoteToastMarkdown(normalized.value.url);
    if (!fetched.ok) {
        return { ok: false, message: fetched.message };
    }
    // Reusing the extension preview host keeps Markdown tabs, titles, and tab
    // labels consistent with extension-initiated previews.
    const previewResult = await previewHost.open(rendererId, {
        kind: "markdown",
        content: fetched.content,
        title: normalized.value.title,
    });
    if (!previewResult.ok) {
        return {
            ok: false,
            message:
                previewResult.message || "Could not open the Markdown preview.",
        };
    }
    return { ok: true, message: "Opened Markdown preview." };
};
