/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type VimEditorAdapter,
    type VimPosition,
    type VimRange,
    type VimRegister,
    type VimSelection,
} from "../../lib/vim/contract/vimTypes";
import {
    handleVimKey,
    type VimKeyInput,
} from "../../lib/vim/engine/vimEngine";
import { type VimState } from "../../lib/vim/engine/vimState";

interface TestAdapterOptions {
    readOnly?: boolean;
    tabSize?: number;
    insertSpaces?: boolean;
}

const clonePosition = (position: VimPosition): VimPosition => ({ ...position });

const cloneSelection = (selection: VimSelection): VimSelection => ({
    anchor: clonePosition(selection.anchor),
    active: clonePosition(selection.active),
});

export const createTestAdapter = (
    initialText: string,
    options: TestAdapterOptions = {},
) => {
    let lines = initialText.split("\n");
    let position: VimPosition = { line: 1, column: 1 };
    let selection: VimSelection | null = null;
    let register: VimRegister = { text: "", linewise: false };
    const undoStack: Array<{
        lines: string[];
        position: VimPosition;
        selection: VimSelection | null;
    }> = [];
    const redoStack: Array<{
        lines: string[];
        position: VimPosition;
        selection: VimSelection | null;
    }> = [];

    const clampPosition = (next: VimPosition): VimPosition => {
        const line = Math.min(Math.max(1, next.line), lines.length);
        const maxColumn = lines[line - 1].length + 1;
        return {
            line,
            column: Math.min(Math.max(1, next.column), maxColumn),
        };
    };

    const sortRange = (range: VimRange): VimRange => {
        const startFirst =
            range.start.line < range.end.line ||
            (range.start.line === range.end.line &&
                range.start.column <= range.end.column);
        return startFirst ? range : { start: range.end, end: range.start };
    };

    const replaceRange = (range: VimRange, text: string) => {
        const sorted = sortRange(range);
        const startLineIndex = sorted.start.line - 1;
        const endLineIndex = sorted.end.line - 1;
        const startText = lines[startLineIndex] ?? "";
        const endText = lines[endLineIndex] ?? "";
        const prefix = startText.slice(0, sorted.start.column - 1);
        const suffix = endText.slice(sorted.end.column - 1);
        const replacement = text.split("\n");
        replacement[0] = `${prefix}${replacement[0]}`;
        replacement[replacement.length - 1] += suffix;
        lines.splice(
            startLineIndex,
            endLineIndex - startLineIndex + 1,
            ...replacement,
        );
    };

    const snapshot = () => ({
        lines: [...lines],
        position: clonePosition(position),
        selection: selection ? cloneSelection(selection) : null,
    });

    const restore = (snap: {
        lines: string[];
        position: VimPosition;
        selection: VimSelection | null;
    }) => {
        lines = [...snap.lines];
        position = clonePosition(snap.position);
        selection = snap.selection ? cloneSelection(snap.selection) : null;
    };

    const adapter: VimEditorAdapter = {
        getLineCount: () => lines.length,
        getLine: (line) => lines[line - 1] ?? "",
        getPosition: () => clonePosition(position),
        getSelection: () =>
            selection ? cloneSelection(selection) : null,
        setPosition: (next) => {
            selection = null;
            position = clampPosition(next);
        },
        setSelection: (next) => {
            selection = cloneSelection(next);
            position = clampPosition(next.active);
        },
        applyEdit: (range, text, cursor, editOptions) => {
            undoStack.push(snapshot());
            redoStack.length = 0;
            replaceRange(range, text);
            if (editOptions?.selection) {
                selection = cloneSelection(editOptions.selection);
                position = clampPosition(editOptions.selection.active);
            } else {
                selection = null;
                position = clampPosition(cursor);
            }
        },
        undo: () => {
            const previous = undoStack.pop();
            if (!previous) return;
            redoStack.push(snapshot());
            restore(previous);
        },
        redo: () => {
            const next = redoStack.pop();
            if (!next) return;
            undoStack.push(snapshot());
            restore(next);
        },
        getRegister: () => ({ ...register }),
        setRegister: (next) => {
            register = { ...next };
        },
        getTabSize: () => options.tabSize ?? 4,
        getInsertSpaces: () => options.insertSpaces ?? true,
        isReadOnly: () => options.readOnly ?? false,
    };

    return {
        adapter,
        getText: () => lines.join("\n"),
        getPosition: () => clonePosition(position),
        getSelection: () =>
            selection ? cloneSelection(selection) : null,
        getRegister: () => ({ ...register }),
        setPosition: (next: VimPosition) => {
            position = clampPosition(next);
            selection = null;
        },
    };
};

export const createDefaultInput = (key: string): VimKeyInput => ({
    key,
    code: key.length === 1 ? `Key${key.toUpperCase()}` : undefined,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
});

export const pressKey = (
    state: VimState,
    adapter: VimEditorAdapter,
    key: string,
    overrides: Partial<VimKeyInput> = {},
) => handleVimKey(state, adapter, { ...createDefaultInput(key), ...overrides });

export const pressKeys = (
    state: VimState,
    adapter: VimEditorAdapter,
    keys: string[],
) => {
    for (const key of keys) pressKey(state, adapter, key);
};
