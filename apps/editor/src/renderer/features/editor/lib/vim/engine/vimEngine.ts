/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type VimEditorAdapter,
    type VimRange,
} from "../contract/vimTypes";
import {
    clampNormalPosition,
    findCharacterPosition,
    firstNonBlankColumn,
    lastCharColumn,
    maxColumn,
    resolveArrowMotion,
    resolveMotion,
} from "../keymap/vimMotions";
import { resolveTextObjectRange } from "../keymap/vimTextObjects";
import {
    getRangeText,
    normalizeRange,
    previousPosition,
} from "./edits/vimEdits";
import {
    applyCharOperator,
    applyCharRangeDelete,
    applyIndentCommand,
    applyJoinCommand,
    applyLineOperator,
    applyOperatorMotion,
    applyPaste,
    enterInsert,
    leaveInsert,
    moveToCharPosition,
    moveToNormalPosition,
    returnToNormal,
    transformCase,
} from "./actions/vimActions";
import {
    clearVimPending,
    consumeVimCount,
    resetVimState,
    type PendingCharAction,
    type VimState,
} from "./vimState";
import {
    applyVisualCase,
    applyVisualJoin,
    applyVisualOperator,
    applyVisualPaste,
    getVisualLineBounds,
    syncVisualSelection,
} from "./visual/vimVisual";

export interface VimKeyInput {
    key: string;
    code?: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    isComposing?: boolean;
}

export interface VimKeyResult {
    handled: boolean;
    preventDefault: boolean;
}


const HANDLED: VimKeyResult = { handled: true, preventDefault: true };
const NOT_HANDLED: VimKeyResult = { handled: false, preventDefault: false };

const MODIFIER_KEYS = new Set([
    "Shift",
    "Control",
    "Alt",
    "Meta",
    "CapsLock",
    "Dead",
    "Unidentified",
]);

const isModifierKey = (key: string) => MODIFIER_KEYS.has(key);
const isCountDigit = (key: string, state: VimState) =>
    /^[0-9]$/.test(key) && !(key === "0" && state.count === "");
const isArrowKey = (key: string) => key.startsWith("Arrow");

const consumeMotionCount = (state: VimState) => {
    const explicitCount = state.count !== "";
    const count = consumeVimCount(state);
    return { count, explicitCount };
};

const consumeOperatorMotionCount = (state: VimState) => {
    const motionExplicit = state.count !== "";
    const motionCount = consumeVimCount(state);
    return {
        count: state.operatorCount * motionCount,
        lineCount: motionExplicit ? motionCount : state.operatorCount,
        lineExplicit: motionExplicit || state.operatorCount !== 1,
    };
};


const handleInsertKey = (
    adapter: VimEditorAdapter,
    input: VimKeyInput,
): VimKeyResult => {
    if (input.metaKey || input.altKey) return NOT_HANDLED;
    if (!input.ctrlKey) return NOT_HANDLED;

    const key = input.key.toLowerCase();
    if (key === "w") {
        if (adapter.isReadOnly()) return HANDLED;
        const position = adapter.getPosition();
        const line = adapter.getLine(position.line);
        const cursorIndex = Math.max(0, position.column - 1);
        let start = cursorIndex;
        while (start > 0 && /\s/.test(line[start - 1])) start -= 1;
        while (
            start > 0 &&
            line[start - 1] !== undefined &&
            !/\s/.test(line[start - 1])
        ) {
            start -= 1;
        }
        if (start === cursorIndex) return HANDLED;
        const range = normalizeRange(
            { line: position.line, column: start + 1 },
            { line: position.line, column: position.column },
        );
        adapter.applyEdit(range, "", {
            line: position.line,
            column: start + 1,
        });
        return HANDLED;
    }
    if (key === "u") {
        if (adapter.isReadOnly()) return HANDLED;
        const position = adapter.getPosition();
        if (position.column <= 1) return HANDLED;
        adapter.applyEdit(
            {
                start: { line: position.line, column: 1 },
                end: { line: position.line, column: position.column },
            },
            "",
            { line: position.line, column: 1 },
        );
        return HANDLED;
    }
    if (key === "h") {
        if (adapter.isReadOnly()) return HANDLED;
        const position = adapter.getPosition();
        if (position.column <= 1) return HANDLED;
        adapter.applyEdit(
            {
                start: { line: position.line, column: position.column - 1 },
                end: { line: position.line, column: position.column },
            },
            "",
            { line: position.line, column: position.column - 1 },
        );
        return HANDLED;
    }
    return NOT_HANDLED;
};

const handlePendingChar = (
    state: VimState,
    adapter: VimEditorAdapter,
    input: VimKeyInput,
): VimKeyResult => {
    const action = state.pendingCharAction;
    if (!action) return NOT_HANDLED;
    const from = clampNormalPosition(adapter, adapter.getPosition());
    if (input.key.length !== 1) {
        clearVimPending(state);
        if (state.mode === "visual" || state.mode === "visual-line") {
            syncVisualSelection(state, adapter);
        }
        return HANDLED;
    }

    if (action === "r") {
        if (state.operator) {
            clearVimPending(state);
            return HANDLED;
        }
        const { count } = consumeMotionCount(state);
        state.pendingCharAction = null;
        if (adapter.isReadOnly()) return HANDLED;
        const position = clampNormalPosition(adapter, adapter.getPosition());
        const line = adapter.getLine(position.line);
        if (line.length === 0) return HANDLED;
        const startIndex = position.column - 1;
        const replaceCount = Math.min(count, line.length - startIndex);
        if (replaceCount <= 0) return HANDLED;
        const range: VimRange = {
            start: position,
            end: {
                line: position.line,
                column: position.column + replaceCount,
            },
        };
        const cursor = {
            line: position.line,
            column: position.column + replaceCount - 1,
        };
        adapter.applyEdit(range, input.key.repeat(replaceCount), cursor);
        moveToCharPosition(adapter, cursor);
        return HANDLED;
    }

    const forward = action === "f" || action === "t";
    const till = action === "t" || action === "T";
    const motionCount = consumeVimCount(state);
    const totalCount = state.operator
        ? state.operatorCount * motionCount
        : motionCount;
    state.lastFind = { char: input.key, forward, till };
    state.pendingCharAction = null;

    const target = findCharacterPosition(
        adapter,
        from,
        input.key,
        forward,
        till,
        totalCount,
    );
    if (!target) {
        clearVimPending(state);
        return HANDLED;
    }

    if (state.operator) {
        const operatorResult = {
            position: target,
            inclusive: !till,
        };
        applyOperatorMotion(state, adapter, operatorResult, from);
        return HANDLED;
    }

    if (state.mode === "visual" || state.mode === "visual-line") {
        state.visualActive = clampNormalPosition(adapter, target);
        syncVisualSelection(state, adapter);
        return HANDLED;
    }

    moveToNormalPosition(adapter, target);
    return HANDLED;
};

const handlePendingTextObject = (
    state: VimState,
    adapter: VimEditorAdapter,
    input: VimKeyInput,
): VimKeyResult => {
    const scope = state.pendingTextObject;
    if (!scope) return NOT_HANDLED;
    state.pendingTextObject = null;
    if (input.key.length !== 1) {
        clearVimPending(state);
        return HANDLED;
    }

    const position =
        state.mode === "visual" || state.mode === "visual-line"
            ? (state.visualActive ?? adapter.getPosition())
            : clampNormalPosition(adapter, adapter.getPosition());
    const range = resolveTextObjectRange(
        adapter,
        position,
        scope,
        input.key,
    );
    if (!range) {
        clearVimPending(state);
        return HANDLED;
    }

    if (state.operator) {
        const operator = state.operator;
        clearVimPending(state);
        applyCharOperator(
            state,
            adapter,
            operator,
            range,
            range.start,
        );
        return HANDLED;
    }

    if (state.mode === "visual" || state.mode === "visual-line") {
        state.mode = "visual";
        state.visualAnchor = range.start;
        state.visualActive = previousPosition(adapter, range.end);
        syncVisualSelection(state, adapter);
    }
    return HANDLED;
};

const handlePendingPrefix = (
    state: VimState,
    adapter: VimEditorAdapter,
    input: VimKeyInput,
): VimKeyResult => {
    const prefix = state.pendingPrefix;
    if (!prefix) return NOT_HANDLED;
    state.pendingPrefix = null;

    if (prefix === ">" || prefix === "<") {
        if (input.key !== prefix || state.operator) {
            clearVimPending(state);
            return HANDLED;
        }
        const { count } = consumeMotionCount(state);
        const position =
            state.mode === "visual" || state.mode === "visual-line"
                ? (state.visualActive ?? adapter.getPosition())
                : clampNormalPosition(adapter, adapter.getPosition());
        applyIndentCommand(
            state,
            adapter,
            position.line,
            position.line + count - 1,
            prefix === ">" ? 1 : -1,
        );
        return HANDLED;
    }

    const position =
        state.mode === "visual" || state.mode === "visual-line"
            ? (state.visualActive ?? adapter.getPosition())
            : clampNormalPosition(adapter, adapter.getPosition());
    const inVisual = state.mode === "visual" || state.mode === "visual-line";

    if (input.key === "J") {
        if (inVisual) {
            applyVisualJoin(state, adapter);
        } else if (state.operator) {
            clearVimPending(state);
        } else {
            const { count, explicitCount } = consumeMotionCount(state);
            applyJoinCommand(
                state,
                adapter,
                position.line,
                explicitCount ? Math.max(2, count) : 2,
                false,
            );
        }
        return HANDLED;
    }

    if (input.key !== "g" && input.key !== "_") {
        clearVimPending(state);
        return HANDLED;
    }

    const motionKey = input.key === "g" ? "gg" : "g_";
    const operatorCounts = state.operator
        ? consumeOperatorMotionCount(state)
        : null;
    const motionCounts = state.operator ? null : consumeMotionCount(state);
    const motionResult = resolveMotion(
        adapter,
        position,
        motionKey,
        operatorCounts
            ? motionKey === "gg"
                ? operatorCounts.lineCount
                : operatorCounts.count
            : (motionCounts?.count ?? 1),
        operatorCounts
            ? motionKey === "gg" && operatorCounts.lineExplicit
            : (motionCounts?.explicitCount ?? false),
        state.lastFind,
    );
    if (!motionResult) {
        clearVimPending(state);
        return HANDLED;
    }
    if (state.operator) {
        applyOperatorMotion(state, adapter, motionResult, position);
    } else if (inVisual) {
        state.visualActive = clampNormalPosition(adapter, motionResult.position);
        syncVisualSelection(state, adapter);
    } else {
        moveToNormalPosition(adapter, motionResult.position);
    }
    return HANDLED;
};

const handleOperatorPending = (
    state: VimState,
    adapter: VimEditorAdapter,
    input: VimKeyInput,
): VimKeyResult => {
    if (!state.operator) return NOT_HANDLED;
    if (isCountDigit(input.key, state)) {
        state.count += input.key;
        return HANDLED;
    }

    const operator = state.operator;
    if (input.key === operator) {
        const { count } = consumeOperatorMotionCount(state);
        const position = clampNormalPosition(adapter, adapter.getPosition());
        clearVimPending(state);
        applyLineOperator(
            state,
            adapter,
            operator,
            position.line,
            position.line + count - 1,
            position,
        );
        return HANDLED;
    }

    if (input.key === "i" || input.key === "a") {
        state.pendingTextObject = input.key === "i" ? "inner" : "around";
        return HANDLED;
    }

    if (input.key === "g" || input.key === ">" || input.key === "<") {
        state.pendingPrefix = input.key as "g" | ">" | "<";
        return HANDLED;
    }

    if (input.key === "f" || input.key === "F" || input.key === "t" || input.key === "T") {
        state.pendingCharAction = input.key as PendingCharAction;
        return HANDLED;
    }

    if (isArrowKey(input.key)) {
        const { count } = consumeOperatorMotionCount(state);
        const position = clampNormalPosition(adapter, adapter.getPosition());
        const motionResult = resolveMotion(
            adapter,
            position,
            input.key,
            count,
            false,
            state.lastFind,
        );
        if (motionResult) {
            applyOperatorMotion(state, adapter, motionResult, position);
        } else {
            clearVimPending(state);
        }
        return HANDLED;
    }

    const motionKey = input.key;
    const countState = consumeOperatorMotionCount(state);
    const position = clampNormalPosition(adapter, adapter.getPosition());
    const isLineMotion = motionKey === "gg" || motionKey === "G";
    const motionResult = resolveMotion(
        adapter,
        position,
        motionKey,
        isLineMotion ? countState.lineCount : countState.count,
        isLineMotion ? countState.lineExplicit : false,
        state.lastFind,
    );
    if (motionResult) {
        applyOperatorMotion(state, adapter, motionResult, position);
    } else {
        clearVimPending(state);
    }
    return HANDLED;
};

const handleNormalKey = (
    state: VimState,
    adapter: VimEditorAdapter,
    input: VimKeyInput,
): VimKeyResult => {
    if (isCountDigit(input.key, state)) {
        state.count += input.key;
        return HANDLED;
    }

    const position = clampNormalPosition(adapter, adapter.getPosition());
    const line = adapter.getLine(position.line);
    const key = input.key;

    if (key === "i" || key === "I" || key === "a" || key === "A") {
        const target =
            key === "i"
                ? position
                : key === "I"
                  ? { line: position.line, column: firstNonBlankColumn(line) }
                  : key === "a"
                    ? {
                          line: position.line,
                          column:
                              line.length === 0
                                  ? 1
                                  : Math.min(position.column + 1, line.length + 1),
                      }
                    : { line: position.line, column: maxColumn(line) };
        state.mode = "normal";
        enterInsert(state, adapter, target);
        return HANDLED;
    }

    if (key === "o" || key === "O") {
        if (adapter.isReadOnly()) return HANDLED;
        clearVimPending(state);
        if (key === "o") {
            const insertion = { line: position.line, column: maxColumn(line) };
            adapter.applyEdit(
                { start: insertion, end: insertion },
                "\n",
                { line: position.line + 1, column: 1 },
            );
            enterInsert(state, adapter, { line: position.line + 1, column: 1 });
        } else {
            const insertion = { line: position.line, column: 1 };
            adapter.applyEdit(
                { start: insertion, end: insertion },
                "\n",
                { line: position.line, column: 1 },
            );
            enterInsert(state, adapter, { line: position.line, column: 1 });
        }
        return HANDLED;
    }

    if (key === "d" || key === "c" || key === "y") {
        const prefixCount = consumeVimCount(state);
        state.operator = key;
        state.operatorCount = prefixCount;
        state.count = "";
        return HANDLED;
    }

    if (key === "g") {
        state.pendingPrefix = "g";
        return HANDLED;
    }
    if (key === ">" || key === "<") {
        state.pendingPrefix = key;
        return HANDLED;
    }

    if (key === "f" || key === "F" || key === "t" || key === "T") {
        state.pendingCharAction = key;
        return HANDLED;
    }

    if (key === "r") {
        state.pendingCharAction = "r";
        return HANDLED;
    }

    if (key === "x" || key === "X" || key === "s") {
        const { count } = consumeMotionCount(state);
        const startColumn =
            key === "X"
                ? Math.max(1, position.column - count)
                : position.column;
        const endColumn =
            key === "X"
                ? position.column
                : Math.min(line.length + 1, position.column + count);
        if (endColumn <= startColumn) return HANDLED;
        const range: VimRange = {
            start: { line: position.line, column: startColumn },
            end: { line: position.line, column: endColumn },
        };
        const cursor = { line: position.line, column: startColumn };
        const enteredInsert = applyCharRangeDelete(
            adapter,
            range,
            cursor,
            key === "s",
        );
        if (enteredInsert) {
            enterInsert(state, adapter, cursor);
        } else {
            moveToCharPosition(adapter, cursor);
        }
        return HANDLED;
    }

    if (key === "D" || key === "C") {
        const range: VimRange = {
            start: position,
            end: { line: position.line, column: maxColumn(line) },
        };
        const enteredInsert = applyCharRangeDelete(
            adapter,
            range,
            position,
            key === "C",
        );
        if (enteredInsert) {
            enterInsert(state, adapter, position);
        } else {
            moveToCharPosition(adapter, position);
        }
        return HANDLED;
    }

    if (key === "Y") {
        const { count } = consumeMotionCount(state);
        clearVimPending(state);
        applyLineOperator(
            state,
            adapter,
            "y",
            position.line,
            position.line + count - 1,
            position,
        );
        return HANDLED;
    }

    if (key === "~") {
        if (adapter.isReadOnly()) return HANDLED;
        const { count } = consumeMotionCount(state);
        const lineText = adapter.getLine(position.line);
        const available = Math.max(0, lineText.length - (position.column - 1));
        const length = Math.min(count, available);
        if (length <= 0) return HANDLED;
        const range: VimRange = {
            start: position,
            end: { line: position.line, column: position.column + length },
        };
        const transformed = transformCase(
            getRangeText(adapter, range.start, range.end),
            "toggle",
        );
        const cursor = clampNormalPosition(adapter, {
            line: position.line,
            column: Math.min(
                position.column + length,
                lastCharColumn(lineText),
            ),
        });
        adapter.applyEdit(range, transformed, cursor);
        moveToNormalPosition(adapter, cursor);
        return HANDLED;
    }

    if (key === "u") {
        clearVimPending(state);
        adapter.undo();
        return HANDLED;
    }

    if (key === "J") {
        const { count, explicitCount } = consumeMotionCount(state);
        applyJoinCommand(
            state,
            adapter,
            position.line,
            explicitCount ? Math.max(2, count) : 2,
            true,
        );
        return HANDLED;
    }

    if (key === "p" || key === "P") {
        consumeVimCount(state);
        applyPaste(state, adapter, key === "P");
        return HANDLED;
    }

    if (key === "v" || key === "V") {
        clearVimPending(state);
        state.mode = key === "v" ? "visual" : "visual-line";
        state.visualAnchor = position;
        state.visualActive = position;
        syncVisualSelection(state, adapter);
        return HANDLED;
    }

    if (isArrowKey(key)) {
        const { count } = consumeMotionCount(state);
        moveToNormalPosition(
            adapter,
            resolveArrowMotion(adapter, position, key, count),
        );
        return HANDLED;
    }

    if (
        key === "h" ||
        key === "j" ||
        key === "k" ||
        key === "l" ||
        key === "w" ||
        key === "W" ||
        key === "b" ||
        key === "B" ||
        key === "e" ||
        key === "E" ||
        key === "0" ||
        key === "^" ||
        key === "$" ||
        key === "G" ||
        key === ";" ||
        key === ","
    ) {
        const { count, explicitCount } = consumeMotionCount(state);
        const motionResult = resolveMotion(
            adapter,
            position,
            key,
            count,
            explicitCount,
            state.lastFind,
        );
        if (motionResult) moveToNormalPosition(adapter, motionResult.position);
        return HANDLED;
    }

    // Normal mode must not let unmapped printable keys fall through to
    // Monaco's textarea. Swallowing them keeps the document unchanged while
    // paste and insert mode remain the explicit editing paths.
    return HANDLED;
};

const handleVisualKey = (
    state: VimState,
    adapter: VimEditorAdapter,
    input: VimKeyInput,
): VimKeyResult => {
    if (isCountDigit(input.key, state)) {
        state.count += input.key;
        return HANDLED;
    }

    const key = input.key;
    const position = clampNormalPosition(
        adapter,
        state.visualActive ?? adapter.getPosition(),
    );

    if (key === "v" || key === "V") {
        if (state.mode === (key === "v" ? "visual" : "visual-line")) {
            returnToNormal(state, adapter);
            return HANDLED;
        }
        const anchor = state.visualAnchor ?? position;
        state.mode = key === "v" ? "visual" : "visual-line";
        state.visualAnchor = anchor;
        state.visualActive = position;
        syncVisualSelection(state, adapter);
        return HANDLED;
    }

    if (key === "o") {
        if (!state.visualAnchor || !state.visualActive) return HANDLED;
        const anchor = state.visualAnchor;
        state.visualAnchor = state.visualActive;
        state.visualActive = anchor;
        syncVisualSelection(state, adapter);
        return HANDLED;
    }

    if (key === "d" || key === "y" || key === "c") {
        if (key !== "y" && adapter.isReadOnly()) return HANDLED;
        applyVisualOperator(state, adapter, key);
        return HANDLED;
    }

    if (key === "p") {
        applyVisualPaste(state, adapter);
        return HANDLED;
    }

    if (key === ">" || key === "<") {
        const bounds = getVisualLineBounds(state);
        if (!bounds) return HANDLED;
        applyIndentCommand(
            state,
            adapter,
            bounds.startLine,
            bounds.endLine,
            key === ">" ? 1 : -1,
        );
        return HANDLED;
    }

    if (key === "~" || key === "u" || key === "U") {
        applyVisualCase(
            state,
            adapter,
            key === "~" ? "toggle" : key === "u" ? "lower" : "upper",
        );
        return HANDLED;
    }

    if (key === "J") {
        applyVisualJoin(state, adapter);
        return HANDLED;
    }

    if (key === "i" || key === "a") {
        state.pendingTextObject = key === "i" ? "inner" : "around";
        return HANDLED;
    }

    if (key === "g") {
        state.pendingPrefix = "g";
        return HANDLED;
    }

    if (key === "f" || key === "F" || key === "t" || key === "T") {
        state.pendingCharAction = key;
        return HANDLED;
    }

    if (isArrowKey(key)) {
        const { count } = consumeMotionCount(state);
        state.visualActive = resolveArrowMotion(
            adapter,
            position,
            key,
            count,
        );
        syncVisualSelection(state, adapter);
        return HANDLED;
    }

    if (
        key === "h" ||
        key === "j" ||
        key === "k" ||
        key === "l" ||
        key === "w" ||
        key === "W" ||
        key === "b" ||
        key === "B" ||
        key === "e" ||
        key === "E" ||
        key === "0" ||
        key === "^" ||
        key === "$" ||
        key === "G" ||
        key === ";" ||
        key === ","
    ) {
        const { count, explicitCount } = consumeMotionCount(state);
        const motionResult = resolveMotion(
            adapter,
            position,
            key,
            count,
            explicitCount,
            state.lastFind,
        );
        if (motionResult) {
            state.visualActive = clampNormalPosition(
                adapter,
                motionResult.position,
            );
            syncVisualSelection(state, adapter);
        }
        return HANDLED;
    }

    return HANDLED;
};

export const handleVimKey = (
    state: VimState,
    adapter: VimEditorAdapter,
    input: VimKeyInput,
): VimKeyResult => {
    if (input.isComposing) return NOT_HANDLED;
    if (isModifierKey(input.key)) return NOT_HANDLED;

    const isEscape =
        input.key === "Escape" ||
        (input.ctrlKey && input.key === "[") ||
        (input.ctrlKey && input.key.toLowerCase() === "c");
    if (isEscape) {
        if (state.mode === "insert") {
            leaveInsert(
                state,
                adapter,
                !(input.ctrlKey && input.key.toLowerCase() === "c"),
            );
            return HANDLED;
        }
        if (state.mode === "visual" || state.mode === "visual-line") {
            returnToNormal(state, adapter);
            return HANDLED;
        }
        clearVimPending(state);
        return HANDLED;
    }

    if (state.mode === "insert") {
        return handleInsertKey(adapter, input);
    }

    if (input.metaKey || input.altKey) return NOT_HANDLED;
    if (input.ctrlKey) {
        if (state.mode === "normal" && !input.shiftKey && input.key.toLowerCase() === "r") {
            clearVimPending(state);
            adapter.redo();
            return HANDLED;
        }
        return NOT_HANDLED;
    }

    if (state.pendingCharAction) {
        return handlePendingChar(state, adapter, input);
    }
    if (state.pendingTextObject) {
        return handlePendingTextObject(state, adapter, input);
    }
    if (state.pendingPrefix) {
        return handlePendingPrefix(state, adapter, input);
    }
    if (state.operator) {
        return handleOperatorPending(state, adapter, input);
    }
    if (state.mode === "visual" || state.mode === "visual-line") {
        return handleVisualKey(state, adapter, input);
    }
    return handleNormalKey(state, adapter, input);
};

export const resetVimEditorState = (state: VimState) => {
    resetVimState(state);
};
