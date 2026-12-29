/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Webview API contract. An extension can ask Axon to open its own packaged
// webview tab in the invoking window. Axon owns extension webview resolution,
// localhost serving, tab placement, and iframe sandboxing; extensions never
// receive target URLs or access tokens. This package stays separate from the
// extension lifecycle contract so webview ownership lives with its own API.

export interface WebviewActionResult {
    ok: boolean;
    message: string;
}

export interface WebviewRegistry {
    // Opens this extension's own shipped webview tab. Main pins the calling
    // extension id, routes the request to the invoking renderer, and the
    // renderer verifies the extension is enabled before opening the existing
    // tab surface.
    open(): Promise<WebviewActionResult>;
}
