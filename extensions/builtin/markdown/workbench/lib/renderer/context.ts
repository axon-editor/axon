/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Rendering context passed to all element renderers. Contains the
// information needed to resolve relative paths, generate links, and
// handle task toggles.

export interface RenderContext {
    // Absolute path to the markdown file being rendered.
    filePath: string;

    // Workspace folder path. Used to resolve absolute image paths.
    // Null if no workspace is open.
    folderPath: string | null;

    // Called when a task checkbox is toggled. The renderer wires this
    // up to the preview's content change handler.
    onTaskToggle?: (line: number, checked: boolean) => void;
}

// Checks if a path points to a video file by extension.
export function isVideoPath(src: string): boolean {
    return /\.(mp4|webm|mov|m4v|ogv)$/i.test(src);
}
