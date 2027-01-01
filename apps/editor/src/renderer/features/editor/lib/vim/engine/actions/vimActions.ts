/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type VimEditorAdapter,
    type VimPosition,
    type VimRange,
} from "../../contract/vimTypes";
import {
    clampCharPosition,
    clampInsertPosition,
    clampNormalPosition,
    firstNonBlankColumn,
    maxColumn,
} from "../../keymap/vimMotions";
import {
    charwiseRange,
    getLinewiseRange,
    getLinewiseText,
    getRangeText,
    indentLines,
    joinLineRange,
    normalizeRange,
} from "../edits/vimEdits";
import { clearVimPending, type VimState } from "../vimState";

export const moveToNormalPosition = (
    adapter: VimEditorAdapter,
    position: VimPosition,
) => {
    const next = clampNormalPosition(adapter, position);
    adapter.setPosition(next);
    return next;
};

export const moveToCharPosition = (
    adapter: VimEditorAdapter,
    position: VimPosition,
) => {
    const next = clampCharPosition(adapter, position);
    adapter.setPosition(next);
    return next;
};

export const setRegister = (
    adapter: VimEditorAdapter,
    text: string,
    linewise: boolean,
) => {
    adapter.setRegister({ text, linewise });
};

export const enterInsert = (
    state: VimState,
    adapter: VimEditorAdapter,
    position: VimPosition,
) => {
    if (adapter.isReadOnly()) return false;
    clearVimPending(state);
    state.mode = "insert";
    state.visualAnchor = null;
    state.visualActive = null;
    adapter.setPosition(clampInsertPosition(adapter, position));
    return true;
};

export const leaveInsert = (
    state: VimState,
    adapter: VimEditorAdapter,
    moveLeft: boolean,
) => {
    clearVimPending(state);
    state.mode = "normal";
    state.visualAnchor = null;
    state.visualActive = null;
    const position = adapter.getPosition();
    const next =
        moveLeft && position.column > 1
            ? { line: position.line, column: position.column - 1 }
            : position;
    moveToNormalPosition(adapter, next);
};

export const returnToNormal = (state: VimState, adapter: VimEditorAdapter) => {
    const position =
        state.visualActive ?? state.visualAnchor ?? adapter.getPosition();
    state.mode = "normal";
    state.visualAnchor = null;
    state.visualActive = null;
    clearVimPending(state);
    moveToNormalPosition(adapter, position);
};


export const selectionCursorAfter = (
    adapter: VimEditorAdapter,
    start: VimPosition,
    text: string,
): VimPosition => {
    const segments = text.split("\n");
    if (segments.length === 1) {
        return clampNormalPosition(adapter, {
            line: start.line,
            column: start.column + Math.max(0, text.length - 1),
        });
    }
    const lastLine = start.line + segments.length - 1;
    const lastSegment = segments[segments.length - 1];
    return clampNormalPosition(adapter, {
        line: Math.min(lastLine, adapter.getLineCount()),
        column: Math.max(1, lastSegment.length),
    });
};

export const applyCharOperator = (
    state: VimState,
    adapter: VimEditorAdapter,
    operator: "d" | "c" | "y",
    range: VimRange,
    cursorAfterYank?: VimPosition,
) => {
    const normalized = normalizeRange(range.start, range.end);
    const text = getRangeText(adapter, normalized.start, normalized.end);
    if (operator === "y") {
        setRegister(adapter, text, false);
        if (cursorAfterYank) moveToCharPosition(adapter, cursorAfterYank);
        return;
    }
    if (adapter.isReadOnly()) return;
    setRegister(adapter, text, false);
    adapter.applyEdit(normalized, "", normalized.start);
    if (operator === "c") {
        enterInsert(state, adapter, normalized.start);
        return;
    }
    state.mode = "normal";
    state.visualAnchor = null;
    state.visualActive = null;
    moveToCharPosition(adapter, normalized.start);
};

export const applyLineOperator = (
    state: VimState,
    adapter: VimEditorAdapter,
    operator: "d" | "c" | "y",
    startLine: number,
    endLine: number,
    cursorAfterYank?: VimPosition,
) => {
    const lineCount = Math.max(1, adapter.getLineCount());
    const start = Math.min(Math.max(1, startLine), lineCount);
    const end = Math.min(Math.max(start, endLine), lineCount);
    const text = getLinewiseText(adapter, start, end);

    if (operator === "y") {
        setRegister(adapter, text, true);
        if (cursorAfterYank) moveToNormalPosition(adapter, cursorAfterYank);
        return;
    }
    if (adapter.isReadOnly()) return;

    setRegister(adapter, text, true);
    if (operator === "d") {
        adapter.applyEdit(getLinewiseRange(adapter, start, end), "", {
            line: start,
            column: 1,
        });
        state.mode = "normal";
        state.visualAnchor = null;
        state.visualActive = null;
        moveToNormalPosition(adapter, {
            line: Math.min(start, adapter.getLineCount()),
            column: 1,
        });
        return;
    }

    const indent = (adapter.getLine(start).match(/^\s*/) ?? [""])[0];
    const range: VimRange = {
        start: { line: start, column: 1 },
        end: { line: end, column: maxColumn(adapter.getLine(end)) },
    };
    const cursor = { line: start, column: indent.length + 1 };
    adapter.applyEdit(range, indent, cursor);
    enterInsert(state, adapter, cursor);
};

export const applyOperatorMotion = (
    state: VimState,
    adapter: VimEditorAdapter,
    motionResult: {
        position: VimPosition;
        linewise?: boolean;
        inclusive?: boolean;
    },
    from: VimPosition,
    yankCursor?: VimPosition,
) => {
    const operator = state.operator;
    if (!operator) return;

    if (motionResult.linewise) {
        const startLine = Math.min(from.line, motionResult.position.line);
        const endLine = Math.max(from.line, motionResult.position.line);
        clearVimPending(state);
        applyLineOperator(
            state,
            adapter,
            operator,
            startLine,
            endLine,
            yankCursor,
        );
        return;
    }

    const range = charwiseRange(
        adapter,
        from,
        motionResult.position,
        Boolean(motionResult.inclusive),
    );
    clearVimPending(state);
    applyCharOperator(state, adapter, operator, range, yankCursor);
};

export const applyCharRangeDelete = (
    adapter: VimEditorAdapter,
    range: VimRange,
    cursor: VimPosition,
    enterInsertMode: boolean,
) => {
    if (adapter.isReadOnly()) return false;
    const normalized = normalizeRange(range.start, range.end);
    const text = getRangeText(adapter, normalized.start, normalized.end);
    setRegister(adapter, text, false);
    adapter.applyEdit(normalized, "", cursor);
    return enterInsertMode;
};

export const applyPaste = (
    state: VimState,
    adapter: VimEditorAdapter,
    before: boolean,
) => {
    if (adapter.isReadOnly()) return;
    const register = adapter.getRegister();
    if (!register.text) return;
    const position = clampNormalPosition(adapter, adapter.getPosition());
    state.mode = "normal";
    state.visualAnchor = null;
    state.visualActive = null;

    if (register.linewise) {
        const line = adapter.getLine(position.line);
        if (before) {
            adapter.applyEdit(
                {
                    start: { line: position.line, column: 1 },
                    end: { line: position.line, column: 1 },
                },
                `${register.text}\n`,
                {
                    line: position.line,
                    column: firstNonBlankColumn(
                        register.text.split("\n")[0] ?? "",
                    ),
                },
            );
            moveToNormalPosition(adapter, {
                line: position.line,
                column: firstNonBlankColumn(
                    register.text.split("\n")[0] ?? "",
                ),
            });
            return;
        }
        const insertion = { line: position.line, column: maxColumn(line) };
        adapter.applyEdit(
            { start: insertion, end: insertion },
            `\n${register.text}`,
            {
                line: position.line + 1,
                column: firstNonBlankColumn(
                    register.text.split("\n")[0] ?? "",
                ),
            },
        );
        moveToNormalPosition(adapter, {
            line: Math.min(position.line + 1, adapter.getLineCount()),
            column: firstNonBlankColumn(
                register.text.split("\n")[0] ?? "",
            ),
        });
        return;
    }

    const line = adapter.getLine(position.line);
    const insertionColumn = before
        ? position.column
        : line.length === 0
          ? 1
          : Math.min(position.column + 1, line.length + 1);
    const insertion = { line: position.line, column: insertionColumn };
    const cursor = selectionCursorAfter(adapter, insertion, register.text);
    adapter.applyEdit({ start: insertion, end: insertion }, register.text, cursor);
    moveToNormalPosition(adapter, cursor);
};

export const applyIndentCommand = (
    state: VimState,
    adapter: VimEditorAdapter,
    startLine: number,
    endLine: number,
    direction: 1 | -1,
) => {
    if (adapter.isReadOnly()) return;
    const lineCount = Math.max(1, adapter.getLineCount());
    const start = Math.min(Math.max(1, startLine), lineCount);
    const end = Math.min(Math.max(start, endLine), lineCount);
    const range: VimRange = {
        start: { line: start, column: 1 },
        end: { line: end, column: maxColumn(adapter.getLine(end)) },
    };
    const cursor = { line: start, column: 1 };
    state.mode = "normal";
    state.visualAnchor = null;
    state.visualActive = null;
    clearVimPending(state);
    adapter.applyEdit(range, indentLines(adapter, start, end, direction), cursor);
    moveToNormalPosition(adapter, cursor);
};

export const applyJoinCommand = (
    state: VimState,
    adapter: VimEditorAdapter,
    startLine: number,
    lineCount: number,
    withSpace: boolean,
) => {
    if (adapter.isReadOnly()) return;
    if (startLine >= adapter.getLineCount() || lineCount < 2) {
        clearVimPending(state);
        return;
    }
    const joined = joinLineRange(adapter, startLine, lineCount, withSpace);
    const range: VimRange = {
        start: { line: startLine, column: 1 },
        end: {
            line: joined.lastLine,
            column: maxColumn(adapter.getLine(joined.lastLine)),
        },
    };
    state.mode = "normal";
    state.visualAnchor = null;
    state.visualActive = null;
    clearVimPending(state);
    adapter.applyEdit(range, joined.text, joined.cursor);
    moveToNormalPosition(adapter, joined.cursor);
};

export const transformCase = (text: string, operation: "upper" | "lower" | "toggle") => {
    if (operation === "upper") return text.toUpperCase();
    if (operation === "lower") return text.toLowerCase();
    return text.replace(/[a-zA-Z]/g, (character) =>
        character === character.toLowerCase()
            ? character.toUpperCase()
            : character.toLowerCase(),
    );
};

