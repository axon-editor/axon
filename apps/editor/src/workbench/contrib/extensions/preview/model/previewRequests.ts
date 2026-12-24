/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { PreviewOpenRequest } from "@axon/previews-api";

// Preview requests live in memory only. The host tab path carries the id and
// title, while the payload stays here so large markdown bodies never reach the
// layout persistence layer. A restored preview tab with no request renders the
// unavailable state instead of trying to resurrect stale extension data.
const previewRequests = new Map<string, PreviewOpenRequest>();

export const registerExtensionPreviewRequest = (
    previewId: string,
    request: PreviewOpenRequest,
) => {
    // Each open call gets a fresh preview id, so overwriting here only happens
    // if the host deliberately reuses an id and wants the newer payload.
    previewRequests.set(previewId, request);
};

export const getExtensionPreviewRequest = (previewId: string) =>
    previewRequests.get(previewId) ?? null;

export const clearExtensionPreviewRequest = (previewId: string) => {
    // Closing a tab does not call this yet because the layout layer owns tab
    // close events. Keeping the helper lets the host clean up when that hook
    // lands without changing the store shape.
    previewRequests.delete(previewId);
};
