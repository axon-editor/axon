/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { PreviewOpenRequest } from "@axon/previews-api";

const EXTENSION_PREVIEW_TAB_PREFIX = "axon-extension-preview:";
const TAB_FIELD_SEPARATOR = ":";
const DEFAULT_PREVIEW_TITLE = "Preview";
const MARKDOWN_PREVIEW_TITLE = "Markdown preview";

const getFileName = (filePath: string) => {
    // Both Windows and POSIX separators can arrive from extension code, so split
    // on either instead of relying on path.posix.
    return filePath.split(/[\\/]/).filter(Boolean).pop() ?? filePath;
};

const decodeField = (value: string) => {
    try {
        return decodeURIComponent(value);
    } catch {
        // A corrupted saved tab path should still produce a readable label instead
        // of throwing while the tab bar renders.
        return value;
    }
};

const parseExtensionPreviewTabPath = (tabPath: string) => {
    if (!isExtensionPreviewTabPath(tabPath)) return null;
    const payload = tabPath.slice(EXTENSION_PREVIEW_TAB_PREFIX.length);
    const separatorIndex = payload.indexOf(TAB_FIELD_SEPARATOR);
    if (separatorIndex < 0) {
        return {
            previewId: decodeField(payload),
            title: DEFAULT_PREVIEW_TITLE,
        };
    }
    return {
        previewId: decodeField(payload.slice(0, separatorIndex)),
        title:
            decodeField(payload.slice(separatorIndex + 1)) ||
            DEFAULT_PREVIEW_TITLE,
    };
};

export const getExtensionPreviewTabLabel = (request: PreviewOpenRequest) => {
    const title = request.title?.trim();
    if (title) return title;
    if (request.kind === "markdown") {
        // Raw markdown content has no file to name the tab after, so use a stable
        // fallback label while file-backed markdown keeps its filename.
        return request.filePath
            ? getFileName(request.filePath)
            : MARKDOWN_PREVIEW_TITLE;
    }
    const fileName = getFileName(request.filePath);
    if (request.kind === "html") return `${fileName} preview`;
    return fileName || DEFAULT_PREVIEW_TITLE;
};

export const createExtensionPreviewTabPath = (
    previewId: string,
    title: string,
) => {
    // The title travels in the virtual tab identity so tab bars and session
    // filtering can label the preview without reading the in-memory request map.
    // The request body stays out of layout storage because markdown content can
    // be large and is not restorable after a window reload.
    return `${EXTENSION_PREVIEW_TAB_PREFIX}${encodeURIComponent(previewId)}${TAB_FIELD_SEPARATOR}${encodeURIComponent(title)}`;
};

export const isExtensionPreviewTabPath = (tabPath: string) =>
    tabPath.startsWith(EXTENSION_PREVIEW_TAB_PREFIX);

export const getExtensionPreviewId = (tabPath: string) =>
    parseExtensionPreviewTabPath(tabPath)?.previewId ?? "";

export const getExtensionPreviewTitle = (tabPath: string) =>
    parseExtensionPreviewTabPath(tabPath)?.title ?? DEFAULT_PREVIEW_TITLE;
