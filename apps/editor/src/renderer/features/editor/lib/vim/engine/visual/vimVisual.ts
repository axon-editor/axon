/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type VimEditorAdapter,
    type VimRange,
} from "../../contract/vimTypes";
import {
    firstNonBlankColumn,
    maxColumn,
} from "../../keymap/vimMotions";
import {
    getLinewiseText,
    getRangeText,
    nextPosition,
    normalizeRange,
} from "../edits/vimEdits";
import { clearVimPending, type VimState } from "../vimState";
import {
    applyCharOperator,
    applyJoinCommand,
    applyLineOperator,
    moveToNormalPosition,
    selectionCursorAfter,
    setRegister,
    transformCase,
} from "../actions/vimActions";

export const syncVisualSelection = (
    state: VimState,
    adapter: VimEditorAdapter,
) => {
    if (!state.visualAnchor || !state.visualActive) return;
    if (state.mode === "visual-line") {
        const startLine = Math.min(
            state.visualAnchor.line,
            state.visualActive.line,
        );
        const endLine = Math.max(
            state.visualAnchor.line,
            state.visualActive.line,
        );
        adapter.setSelection({
            anchor: { line: startLine, column: 1 },
            active: {
                line: endLine,
                column: maxColumn(adapter.getLine(endLine)),
            },
        });
        return;
    }

    const ordered = normalizeRange(state.visualAnchor, state.visualActive);
    adapter.setSelection({
        anchor: ordered.start,
        active: nextPosition(adapter, ordered.end),
    });
};

const getVisualCharRange = (
    state: VimState,
    adapter: VimEditorAdapter,
): VimRange | null => {
    if (!state.visualAnchor || !state.visualActive) return null;
    const ordered = normalizeRange(state.visualAnchor, state.visualActive);
    return {
        start: ordered.start,
        end: nextPosition(adapter, ordered.end),
    };
};

export const getVisualLineBounds = (state: VimState) => {
    if (!state.visualAnchor || !state.visualActive) return null;
    return {
        startLine: Math.min(state.visualAnchor.line, state.visualActive.line),
        endLine: Math.max(state.visualAnchor.line, state.visualActive.line),
    };
};


export const applyVisualCase = (
    state: VimState,
    adapter: VimEditorAdapter,
    operation: "upper" | "lower" | "toggle",
) => {
    if (adapter.isReadOnly()) return;
    const bounds = getVisualLineBounds(state);
    const charRange = getVisualCharRange(state, adapter);
    if (!bounds || !charRange) return;
    const range =
        state.mode === "visual-line"
            ? {
                  start: { line: bounds.startLine, column: 1 },
                  end: {
                      line: bounds.endLine,
                      column: maxColumn(adapter.getLine(bounds.endLine)),
                  },
              }
            : charRange;
    const text = transformCase(
        getRangeText(adapter, range.start, range.end),
        operation,
    );
    adapter.applyEdit(range, text, range.start);
    state.mode = "normal";
    state.visualAnchor = null;
    state.visualActive = null;
    moveToNormalPosition(adapter, range.start);
};

export const applyVisualJoin = (state: VimState, adapter: VimEditorAdapter) => {
    const bounds = getVisualLineBounds(state);
    if (!bounds) return;
    applyJoinCommand(
        state,
        adapter,
        bounds.startLine,
        bounds.endLine - bounds.startLine + 1,
        true,
    );
};

export const applyVisualPaste = (state: VimState, adapter: VimEditorAdapter) => {
    if (adapter.isReadOnly()) return;
    const register = adapter.getRegister();
    if (!register.text) return;

    if (state.mode === "visual-line") {
        const bounds = getVisualLineBounds(state);
        if (!bounds) return;
        const selected = getLinewiseText(
            adapter,
            bounds.startLine,
            bounds.endLine,
        );
        const range: VimRange = {
            start: { line: bounds.startLine, column: 1 },
            end: {
                line: bounds.endLine,
                column: maxColumn(adapter.getLine(bounds.endLine)),
            },
        };
        const cursor = {
            line: bounds.startLine,
            column: firstNonBlankColumn(register.text.split("\n")[0] ?? ""),
        };
        adapter.applyEdit(range, register.text, cursor);
        setRegister(adapter, selected, true);
        state.mode = "normal";
        state.visualAnchor = null;
        state.visualActive = null;
        moveToNormalPosition(adapter, cursor);
        return;
    }

    const range = getVisualCharRange(state, adapter);
    if (!range) return;
    const selected = getRangeText(adapter, range.start, range.end);
    const cursor = selectionCursorAfter(adapter, range.start, register.text);
    adapter.applyEdit(range, register.text, cursor);
    setRegister(adapter, selected, false);
    state.mode = "normal";
    state.visualAnchor = null;
    state.visualActive = null;
    moveToNormalPosition(adapter, cursor);
};

export const applyVisualOperator = (
    state: VimState,
    adapter: VimEditorAdapter,
    operator: "d" | "c" | "y",
) => {
    if (state.mode === "visual-line") {
        const bounds = getVisualLineBounds(state);
        if (!bounds) return;
        clearVimPending(state);
        applyLineOperator(
            state,
            adapter,
            operator,
            bounds.startLine,
            bounds.endLine,
            { line: bounds.startLine, column: 1 },
        );
        if (operator === "y") {
            state.mode = "normal";
            state.visualAnchor = null;
            state.visualActive = null;
        }
        return;
    }
    const range = getVisualCharRange(state, adapter);
    if (!range) return;
    clearVimPending(state);
    applyCharOperator(state, adapter, operator, range, range.start);
    if (operator === "y") {
        state.mode = "normal";
        state.visualAnchor = null;
        state.visualActive = null;
    }
};

