/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Positions follow Monaco's public editor contract: lines and columns are
// 1-based and columns count UTF-16 code units. Normal-mode movement clamps to
// real characters, while insert-mode entry can place the cursor one column past
// the last character on a line.
export interface VimPosition {
    line: number;
    column: number;
}

export interface VimRange {
    start: VimPosition;
    end: VimPosition;
}

export interface VimSelection {
    anchor: VimPosition;
    active: VimPosition;
}

export interface VimRegister {
    text: string;
    linewise: boolean;
}

export interface VimMotionResult {
    position: VimPosition;
    linewise?: boolean;
    inclusive?: boolean;
}

export interface VimApplyEditOptions {
    selection?: VimSelection;
}

// The engine owns key semantics and range math, while this adapter owns the
// actual document and selection mutations. Keeping the boundary narrow makes
// the Vim state machine testable without booting Monaco or Electron.
export interface VimEditorAdapter {
    getLineCount: () => number;
    getLine: (line: number) => string;
    getPosition: () => VimPosition;
    getSelection: () => VimSelection | null;
    setPosition: (position: VimPosition) => void;
    setSelection: (selection: VimSelection) => void;
    applyEdit: (
        range: VimRange,
        text: string,
        cursor: VimPosition,
        options?: VimApplyEditOptions,
    ) => void;
    undo: () => void;
    redo: () => void;
    getRegister: () => VimRegister;
    setRegister: (register: VimRegister) => void;
    getTabSize: () => number;
    getInsertSpaces: () => boolean;
    isReadOnly: () => boolean;
}
