/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Preview requests stay serializable because they cross the extension-host
// boundary. Axon owns every renderer, theme token, asset authorization check,
// and preview server; callers only describe what the host should render. This
// contract lives in its own API package so preview ownership stays separate
// from the extension lifecycle contract.

export type BuiltinPreviewKind =
    | "markdown"
    | "html"
    | "media"
    | "pdf"
    | "binary";

export interface MarkdownPreviewOpenRequest {
    kind: "markdown";
    content: string;
    filePath?: string;
    folderPath?: string | null;
    title?: string;
}

export interface FilePreviewOpenRequest {
    kind: Exclude<BuiltinPreviewKind, "markdown">;
    filePath: string;
    folderPath?: string | null;
    title?: string;
}

export type PreviewOpenRequest =
    | MarkdownPreviewOpenRequest
    | FilePreviewOpenRequest;

export interface PreviewOpenResult {
    ok: boolean;
    message: string;
    previewId?: string;
}

export interface PreviewRegistry {
    // The host owns the concrete surface, currently a dedicated preview tab,
    // and resolves after the renderer confirms the tab mounted. Callers never
    // receive a component handle because renderer nodes cannot cross the
    // extension-host boundary.
    open(request: PreviewOpenRequest): Promise<PreviewOpenResult>;
}
