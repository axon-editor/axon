/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

const ABSOLUTE_PATH_PATTERN =
    /^([a-zA-Z]:[\\/]|\/|[a-zA-Z][a-zA-Z0-9+.-]*:\/\/)/;
const VIRTUAL_TAB_URI_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;

export const isAbsoluteTabPath = (path: string) => {
    // URI-style tab paths such as axon://workbench/problems and Windows drive
    // paths must not be joined onto the workspace root.
    return ABSOLUTE_PATH_PATTERN.test(path);
};

export const isVirtualTabUri = (path: string) => {
    // openFile is for real files only. Virtual surfaces must already exist and
    // can only be revealed or closed by their host-owned tab path.
    return VIRTUAL_TAB_URI_PATTERN.test(path);
};

export const resolveTabPath = (path: string, folderPath: string | null) => {
    if (isAbsoluteTabPath(path) || !folderPath) return path;
    // Strip one trailing separator so the joined path does not contain a double
    // slash that later capability checks would have to normalize.
    return `${folderPath.replace(/[\\/]$/, "")}/${path}`;
};
