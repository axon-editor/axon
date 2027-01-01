/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Breadcrumb entries keep their absolute path so clicking a folder segment can
// fetch that folder directly, regardless of how many trailing segments the bar
// currently displays.
import { normalizePath } from "@axon-editor/renderer/features/editor/lib/formatting/editorDocumentHelpers";

export const BREADCRUMB_VISIBLE_COUNT = 4;

export interface BreadcrumbPathItem {
    name: string;
    path: string;
    isDirectory: boolean;
}

export const buildBreadcrumbPathItems = (
    filePath: string,
    workspaceRoot?: string | null,
): BreadcrumbPathItem[] => {
    const normalized = normalizePath(filePath);
    if (!normalized) return [];

    const normalizedRoot = workspaceRoot
        ? normalizePath(workspaceRoot)
        : null;
    if (
        normalizedRoot &&
        (normalized === normalizedRoot ||
            normalized.startsWith(`${normalizedRoot}/`))
    ) {
        // Breadcrumb clicks must stay inside an approved workspace root. Starting
        // the strip at the workspace folder keeps every visible segment fetchable
        // instead of exposing unauthorized filesystem ancestors.
        const rootName =
            normalizedRoot.split("/").filter(Boolean).pop() ?? normalizedRoot;
        const rootItem: BreadcrumbPathItem = {
            name: rootName,
            path: normalizedRoot,
            isDirectory: true,
        };
        const relativeNames = normalized
            .slice(normalizedRoot.length)
            .split("/")
            .filter(Boolean);
        return [
            rootItem,
            ...relativeNames.map((name, index) => ({
                name,
                path: `${normalizedRoot}/${relativeNames
                    .slice(0, index + 1)
                    .join("/")}`,
                isDirectory: index < relativeNames.length - 1,
            })),
        ];
    }

    const isUncPath = normalized.startsWith("//");
    const isPosixAbsolute = !isUncPath && normalized.startsWith("/");
    const rootPrefix = isUncPath ? "//" : isPosixAbsolute ? "/" : "";
    const names = normalized.split("/").filter(Boolean);

    return names.map((name, index) => {
        const path =
            index === 0
                ? `${rootPrefix}${name}`
                : `${rootPrefix}${names.slice(0, index + 1).join("/")}`;
        return {
            name,
            path,
            isDirectory: index < names.length - 1,
        };
    });
};
