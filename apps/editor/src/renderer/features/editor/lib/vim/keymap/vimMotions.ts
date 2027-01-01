/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type VimEditorAdapter,
    type VimMotionResult,
    type VimPosition,
} from "../contract/vimTypes";
import { type VimFindState } from "../engine/vimState";

// Vim word rules split identifier characters from punctuation for w/b/e, while
// W/B/E treat every non-whitespace sequence as one word. The regex uses unicode
// letter/number classes so non-ASCII identifiers move like users expect.
const WORD_CHARACTER = /[\p{L}\p{N}_]/u;
const WHITESPACE = /\s/;

const isWhitespace = (character: string) => WHITESPACE.test(character);
const charClass = (character: string, bigWord: boolean) => {
    if (isWhitespace(character)) return 0;
    if (bigWord) return 1;
    return WORD_CHARACTER.test(character) ? 1 : 2;
};

export const lastCharColumn = (line: string) => Math.max(1, line.length);
export const maxColumn = (line: string) => line.length + 1;

// Arrow navigation follows a normal text editor rather than Vim's strict
// character-cell clamp: the caret may rest after the last character and wrap
// across empty or adjacent lines. Normal-mode Vim commands clamp for their own
// operators, while this shared clamp preserves that caret position.
export const clampNormalPosition = (
    adapter: VimEditorAdapter,
    position: VimPosition,
): VimPosition => {
    const lineCount = Math.max(1, adapter.getLineCount());
    const line = Math.min(Math.max(1, position.line), lineCount);
    const column = Math.min(
        Math.max(1, position.column),
        maxColumn(adapter.getLine(line)),
    );
    return { line, column };
};

// Vim operators still land on real characters after deletes and yanks. Only
// caret navigation and insert entry should be allowed past the final column.
export const clampCharPosition = (
    adapter: VimEditorAdapter,
    position: VimPosition,
): VimPosition => {
    const lineCount = Math.max(1, adapter.getLineCount());
    const line = Math.min(Math.max(1, position.line), lineCount);
    const column = Math.min(
        Math.max(1, position.column),
        lastCharColumn(adapter.getLine(line)),
    );
    return { line, column };
};

export const clampInsertPosition = (
    adapter: VimEditorAdapter,
    position: VimPosition,
): VimPosition => {
    const lineCount = Math.max(1, adapter.getLineCount());
    const line = Math.min(Math.max(1, position.line), lineCount);
    const column = Math.min(
        Math.max(1, position.column),
        maxColumn(adapter.getLine(line)),
    );
    return { line, column };
};

export const firstNonBlankColumn = (line: string) => {
    const index = line.search(/\S/);
    return index === -1 ? 1 : index + 1;
};

export const lastNonBlankColumn = (line: string) => {
    const trimmed = line.trimEnd();
    return trimmed.length > 0 ? trimmed.length : 1;
};

interface LineCursor {
    line: number;
    index: number;
}

const cursorFromPosition = (position: VimPosition): LineCursor => ({
    line: position.line,
    index: position.column - 1,
});

const readCursor = (
    adapter: VimEditorAdapter,
    cursor: LineCursor,
): string | null => {
    const text = adapter.getLine(cursor.line);
    if (cursor.index < 0 || cursor.index >= text.length) return null;
    return text[cursor.index];
};

const moveCursorForward = (
    adapter: VimEditorAdapter,
    cursor: LineCursor,
): boolean => {
    const text = adapter.getLine(cursor.line);
    if (cursor.index + 1 < text.length) {
        cursor.index += 1;
        return true;
    }
    if (cursor.line >= adapter.getLineCount()) return false;
    cursor.line += 1;
    cursor.index = 0;
    return true;
};

const moveCursorBackward = (
    adapter: VimEditorAdapter,
    cursor: LineCursor,
): boolean => {
    if (cursor.index > 0) {
        cursor.index -= 1;
        return true;
    }
    if (cursor.line <= 1) return false;
    cursor.line -= 1;
    const text = adapter.getLine(cursor.line);
    cursor.index = Math.max(0, text.length - 1);
    return true;
};

const nextWordStart = (
    adapter: VimEditorAdapter,
    start: VimPosition,
    bigWord: boolean,
): VimPosition => {
    const cursor = cursorFromPosition(start);
    const lineCount = adapter.getLineCount();

    for (;;) {
        const character = readCursor(adapter, cursor);
        if (character === null) {
            if (!moveCursorForward(adapter, cursor)) {
                return clampNormalPosition(adapter, start);
            }
            continue;
        }
        const cls = charClass(character, bigWord);
        if (cls !== 0) {
            const groupLine = cursor.line;
            while (cursor.line === groupLine) {
                const current = readCursor(adapter, cursor);
                if (
                    current === null ||
                    charClass(current, bigWord) !== cls
                ) {
                    break;
                }
                if (!moveCursorForward(adapter, cursor)) break;
            }
        }
        while (cursor.line <= lineCount) {
            const next = readCursor(adapter, cursor);
            if (next !== null && !isWhitespace(next)) {
                return clampNormalPosition(adapter, {
                    line: cursor.line,
                    column: cursor.index + 1,
                });
            }
            if (!moveCursorForward(adapter, cursor)) {
                return clampNormalPosition(adapter, {
                    line: cursor.line,
                    column: lastCharColumn(adapter.getLine(cursor.line)),
                });
            }
        }
    }
};

const previousWordStart = (
    adapter: VimEditorAdapter,
    start: VimPosition,
    bigWord: boolean,
): VimPosition => {
    const cursor = cursorFromPosition(start);

    for (;;) {
        if (!moveCursorBackward(adapter, cursor)) {
            return clampNormalPosition(adapter, start);
        }
        const character = readCursor(adapter, cursor);
        if (character === null) continue;
        if (isWhitespace(character)) continue;

        const cls = charClass(character, bigWord);
        const groupLine = cursor.line;
        for (;;) {
            const previousLine = cursor.line;
            const previousIndex = cursor.index;
            if (!moveCursorBackward(adapter, cursor)) break;
            const previous = readCursor(adapter, cursor);
            if (
                cursor.line !== groupLine ||
                previous === null ||
                charClass(previous, bigWord) !== cls
            ) {
                cursor.line = previousLine;
                cursor.index = previousIndex;
                break;
            }
        }
        return clampNormalPosition(adapter, {
            line: cursor.line,
            column: cursor.index + 1,
        });
    }
};

const wordEnd = (
    adapter: VimEditorAdapter,
    start: VimPosition,
    bigWord: boolean,
): VimPosition => {
    const cursor = cursorFromPosition(start);
    const lineCount = adapter.getLineCount();

    if (!moveCursorForward(adapter, cursor)) {
        return clampNormalPosition(adapter, start);
    }
    for (;;) {
        if (cursor.line > lineCount) {
            return clampNormalPosition(adapter, start);
        }
        const character = readCursor(adapter, cursor);
        if (character !== null && !isWhitespace(character)) break;
        if (!moveCursorForward(adapter, cursor)) {
            return clampNormalPosition(adapter, {
                line: cursor.line,
                column: lastCharColumn(adapter.getLine(cursor.line)),
            });
        }
    }

    const cls = charClass(readCursor(adapter, cursor) as string, bigWord);
    const groupLine = cursor.line;
    for (;;) {
        const previousLine = cursor.line;
        const previousIndex = cursor.index;
        if (!moveCursorForward(adapter, cursor)) break;
        const next = readCursor(adapter, cursor);
        if (
            cursor.line !== groupLine ||
            next === null ||
            charClass(next, bigWord) !== cls
        ) {
            cursor.line = previousLine;
            cursor.index = previousIndex;
            break;
        }
    }
    return clampNormalPosition(adapter, {
        line: cursor.line,
        column: cursor.index + 1,
    });
};

export const resolveArrowMotion = (
    adapter: VimEditorAdapter,
    from: VimPosition,
    key: string,
    count: number,
): VimPosition => {
    const lineCount = Math.max(1, adapter.getLineCount());
    let line = Math.min(Math.max(1, from.line), lineCount);
    let column = Math.max(1, from.column);

    for (let step = 0; step < count; step += 1) {
        const text = adapter.getLine(line);
        const columnAtEnd = maxColumn(text);
        if (key === "ArrowLeft") {
            if (column > 1) {
                column -= 1;
                continue;
            }
            if (line <= 1) continue;
            line -= 1;
            column = maxColumn(adapter.getLine(line));
            continue;
        }
        if (key === "ArrowRight") {
            if (column < columnAtEnd) {
                column += 1;
                continue;
            }
            if (line >= lineCount) continue;
            line += 1;
            column = 1;
            continue;
        }
        if (key === "ArrowUp") {
            if (line <= 1) continue;
            line -= 1;
            column = Math.min(column, maxColumn(adapter.getLine(line)));
            continue;
        }
        if (key === "ArrowDown") {
            if (line >= lineCount) continue;
            line += 1;
            column = Math.min(column, maxColumn(adapter.getLine(line)));
        }
    }

    return clampNormalPosition(adapter, { line, column });
};

export const findCharacterPosition = (
    adapter: VimEditorAdapter,
    position: VimPosition,
    character: string,
    forward: boolean,
    till: boolean,
    count: number,
): VimPosition | null => {
    const text = adapter.getLine(position.line);
    let index = position.column - 1;
    const direction = forward ? 1 : -1;

    for (let remaining = count; remaining > 0; remaining -= 1) {
        let found = -1;
        for (
            let candidate = index + direction;
            candidate >= 0 && candidate < text.length;
            candidate += direction
        ) {
            if (text[candidate] === character) {
                found = candidate;
                break;
            }
        }
        if (found === -1) return null;
        index = found;
    }

    if (till) {
        const result = index - direction;
        if (result < 0 || result >= text.length) return null;
        return { line: position.line, column: result + 1 };
    }
    return { line: position.line, column: index + 1 };
};

export const resolveMotion = (
    adapter: VimEditorAdapter,
    from: VimPosition,
    key: string,
    count: number,
    explicitCount: boolean,
    lastFind: VimFindState | null,
): VimMotionResult | null => {
    const line = adapter.getLine(from.line);
    const lineCount = Math.max(1, adapter.getLineCount());

    switch (key) {
        case "h":
        case "ArrowLeft":
            return {
                position: clampNormalPosition(adapter, {
                    line: from.line,
                    column: Math.max(1, from.column - count),
                }),
            };
        case "l":
        case "ArrowRight": {
            const maxChar = lastCharColumn(line);
            return {
                position: clampNormalPosition(adapter, {
                    line: from.line,
                    column:
                        from.column > maxChar
                            ? from.column
                            : Math.min(maxChar, from.column + count),
                }),
            };
        }
        case "j":
        case "ArrowDown": {
            const targetLine = Math.min(from.line + count, lineCount);
            return {
                position: clampNormalPosition(adapter, {
                    line: targetLine,
                    column: from.column,
                }),
                linewise: true,
            };
        }
        case "k":
        case "ArrowUp": {
            const targetLine = Math.max(from.line - count, 1);
            return {
                position: clampNormalPosition(adapter, {
                    line: targetLine,
                    column: from.column,
                }),
                linewise: true,
            };
        }
        case "w": {
            let position = from;
            for (let step = 0; step < count; step += 1) {
                position = nextWordStart(adapter, position, false);
            }
            return { position };
        }
        case "W": {
            let position = from;
            for (let step = 0; step < count; step += 1) {
                position = nextWordStart(adapter, position, true);
            }
            return { position };
        }
        case "b": {
            let position = from;
            for (let step = 0; step < count; step += 1) {
                position = previousWordStart(adapter, position, false);
            }
            return { position };
        }
        case "B": {
            let position = from;
            for (let step = 0; step < count; step += 1) {
                position = previousWordStart(adapter, position, true);
            }
            return { position };
        }
        case "e": {
            let position = from;
            for (let step = 0; step < count; step += 1) {
                position = wordEnd(adapter, position, false);
            }
            return { position, inclusive: true };
        }
        case "E": {
            let position = from;
            for (let step = 0; step < count; step += 1) {
                position = wordEnd(adapter, position, true);
            }
            return { position, inclusive: true };
        }
        case "0":
            return { position: { line: from.line, column: 1 } };
        case "^":
            return {
                position: {
                    line: from.line,
                    column: firstNonBlankColumn(line),
                },
            };
        case "$":
            return {
                position: {
                    line: from.line,
                    column: lastCharColumn(line),
                },
                inclusive: true,
            };
        case "gg": {
            const targetLine = explicitCount
                ? Math.min(Math.max(1, count), lineCount)
                : 1;
            return {
                position: {
                    line: targetLine,
                    column: firstNonBlankColumn(
                        adapter.getLine(targetLine),
                    ),
                },
                linewise: true,
            };
        }
        case "G": {
            const targetLine = explicitCount
                ? Math.min(Math.max(1, count), lineCount)
                : lineCount;
            return {
                position: {
                    line: targetLine,
                    column: firstNonBlankColumn(
                        adapter.getLine(targetLine),
                    ),
                },
                linewise: true,
            };
        }
        case ";":
        case ",": {
            if (!lastFind) return null;
            const forward = key === "," ? !lastFind.forward : lastFind.forward;
            const target = findCharacterPosition(
                adapter,
                from,
                lastFind.char,
                forward,
                lastFind.till,
                count,
            );
            if (!target) return null;
            return { position: target };
        }
        case "g_":
            return {
                position: {
                    line: from.line,
                    column: lastNonBlankColumn(line),
                },
                inclusive: true,
            };
        default:
            return null;
    }
};
