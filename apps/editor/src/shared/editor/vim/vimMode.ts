/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Shared mode contract used by both the editor key engine and the status bar.
// Keeping the union in shared code prevents the workbench chrome from importing
// editor feature internals just to display the active mode label.
export type VimMode = "normal" | "insert" | "visual" | "visual-line";

export const VIM_MODE_LABELS: Record<VimMode, string> = {
    normal: "NORMAL",
    insert: "INSERT",
    visual: "VISUAL",
    "visual-line": "V-LINE",
};

export interface VimEditorStatus {
    filePath: string;
    mode: VimMode;
}
