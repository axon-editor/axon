/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type VimMode } from "@axon-editor/shared/editor/vim/vimMode";
import { type VimPosition } from "../contract/vimTypes";

export type PendingOperator = "d" | "c" | "y";
export type PendingTextObject = "inner" | "around";
export type PendingCharAction = "r" | "f" | "F" | "t" | "T";
export type PendingPrefix = "g" | ">" | "<";

export interface VimFindState {
    char: string;
    forward: boolean;
    till: boolean;
}

export interface VimState {
    mode: VimMode;
    count: string;
    operator: PendingOperator | null;
    operatorCount: number;
    pendingCharAction: PendingCharAction | null;
    pendingPrefix: PendingPrefix | null;
    pendingTextObject: PendingTextObject | null;
    lastFind: VimFindState | null;
    visualAnchor: VimPosition | null;
    visualActive: VimPosition | null;
}

export const createVimState = (): VimState => ({
    mode: "normal",
    count: "",
    operator: null,
    operatorCount: 1,
    pendingCharAction: null,
    pendingPrefix: null,
    pendingTextObject: null,
    lastFind: null,
    visualAnchor: null,
    visualActive: null,
});

// Clearing pending motion state is a separate operation from leaving Insert
// mode. A cancelled operator can reset its prefix without resetting the cursor
// or the user's last find-character target.
export const clearVimPending = (state: VimState) => {
    state.count = "";
    state.operator = null;
    state.operatorCount = 1;
    state.pendingCharAction = null;
    state.pendingPrefix = null;
    state.pendingTextObject = null;
};

export const resetVimState = (state: VimState, mode: VimMode = "normal") => {
    clearVimPending(state);
    state.mode = mode;
    state.visualAnchor = null;
    state.visualActive = null;
};

export const consumeVimCount = (state: VimState): number => {
    const count = state.count ? Number.parseInt(state.count, 10) : 1;
    state.count = "";
    // A malformed or overflowing count should still behave like a single key
    // press instead of turning into NaN or an unbounded loop.
    return Number.isFinite(count) && count > 0 ? count : 1;
};
