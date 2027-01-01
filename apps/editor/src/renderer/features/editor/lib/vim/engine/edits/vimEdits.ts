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
    clampNormalPosition,
    firstNonBlankColumn,
    lastCharColumn,
    maxColumn,
} from "../../keymap/vimMotions";

export const comparePositions = (left: VimPosition, right: VimPosition) => {
    if (left.line !== right.line) return left.line - right.line;
    return left.column - right.column;
};

export const normalizeRange = (start: VimPosition, end: VimPosition) =>
    comparePositions(start, end) <= 0
        ? { start, end }
        : { start: end, end: start };

export const nextPosition = (
    adapter: VimEditorAdapter,
    position: VimPosition,
): VimPosition => {
    const line = adapter.getLine(position.line);
    if (line.length === 0) {
        return { line: position.line, column: 1 };
    }
    return {
        line: position.line,
        column: Math.min(position.column + 1, line.length + 1),
    };
};

export const previousPosition = (
    adapter: VimEditorAdapter,
    position: VimPosition,
): VimPosition => {
    if (position.column > 1) {
        return { line: position.line, column: position.column - 1 };
    }
    if (position.line > 1) {
        const line = position.line - 1;
        return { line, column: lastCharColumn(adapter.getLine(line)) };
    }
    return position;
};

export const getRangeText = (
    adapter: VimEditorAdapter,
    start: VimPosition,
    end: VimPosition,
): string => {
    const range = normalizeRange(start, end);
    const startLine = adapter.getLine(range.start.line);
    if (range.start.line === range.end.line) {
        return startLine.slice(range.start.column - 1, range.end.column - 1);
    }

    const parts: string[] = [];
    parts.push(startLine.slice(range.start.column - 1));
    for (let line = range.start.line + 1; line < range.end.line; line += 1) {
        parts.push(adapter.getLine(line));
    }
    parts.push(
        adapter
            .getLine(range.end.line)
            .slice(0, Math.max(0, range.end.column - 1)),
    );
    return parts.join("\n");
};

export const getLinewiseText = (
    adapter: VimEditorAdapter,
    startLine: number,
    endLine: number,
) => {
    const lines: string[] = [];
    for (let line = startLine; line <= endLine; line += 1) {
        lines.push(adapter.getLine(line));
    }
    return lines.join("\n");
};

// Deleting linewise ranges from the start of the buffer needs a different
// endpoint than deleting from the middle. Starting at line one must also drop
// the newline after the last removed line, while deleting the final buffer line
// leaves one empty row instead of trailing phantom newlines.
export const getLinewiseRange = (
    adapter: VimEditorAdapter,
    startLine: number,
    endLine: number,
): VimRange => {
    const lineCount = Math.max(1, adapter.getLineCount());
    const start = Math.min(Math.max(1, startLine), lineCount);
    const end = Math.min(Math.max(start, endLine), lineCount);

    if (start === 1) {
        if (end < lineCount) {
            return {
                start: { line: 1, column: 1 },
                end: { line: end + 1, column: 1 },
            };
        }
        return {
            start: { line: 1, column: 1 },
            end: { line: end, column: maxColumn(adapter.getLine(end)) },
        };
    }

    return {
        start: {
            line: start - 1,
            column: maxColumn(adapter.getLine(start - 1)),
        },
        end: { line: end, column: maxColumn(adapter.getLine(end)) },
    };
};

export const linewiseCursorAfterDelete = (
    adapter: VimEditorAdapter,
    startLine: number,
    cursorColumn: number,
): VimPosition =>
    clampNormalPosition(adapter, {
        line: Math.min(startLine, adapter.getLineCount()),
        column: cursorColumn,
    });

export const charwiseRange = (
    adapter: VimEditorAdapter,
    from: VimPosition,
    target: VimPosition,
    inclusive: boolean,
): VimRange => {
    const ordered = normalizeRange(from, target);
    if (ordered.start.line === ordered.end.line) {
        if (!inclusive) {
            return ordered;
        }
        return {
            start: ordered.start,
            end: nextPosition(adapter, ordered.end),
        };
    }

    if (!inclusive) return ordered;
    return {
        start: ordered.start,
        end: nextPosition(adapter, ordered.end),
    };
};

export const indentationUnit = (adapter: VimEditorAdapter) =>
    adapter.getInsertSpaces()
        ? " ".repeat(adapter.getTabSize())
        : "\t";

export const indentLines = (
    adapter: VimEditorAdapter,
    startLine: number,
    endLine: number,
    direction: 1 | -1,
) => {
    const unit = indentationUnit(adapter);
    const lines: string[] = [];
    for (let line = startLine; line <= endLine; line += 1) {
        const text = adapter.getLine(line);
        if (direction > 0) {
            lines.push(`${unit}${text}`);
            continue;
        }
        const tabSize = Math.max(1, adapter.getTabSize());
        if (text.startsWith("\t")) {
            lines.push(text.slice(1));
        } else {
            let removed = 0;
            while (
                removed < tabSize &&
                removed < text.length &&
                text[removed] === " "
            ) {
                removed += 1;
            }
            lines.push(text.slice(removed));
        }
    }
    return lines.join("\n");
};

export const joinLineRange = (
    adapter: VimEditorAdapter,
    startLine: number,
    lineCount: number,
    withSpace: boolean,
) => {
    const lastLine = Math.min(
        adapter.getLineCount(),
        startLine + Math.max(0, lineCount - 1),
    );
    let joined = adapter.getLine(startLine);
    let firstTrimmed = "";
    for (let line = startLine + 1; line <= lastLine; line += 1) {
        const nextText = adapter.getLine(line);
        if (line === startLine + 1) {
            firstTrimmed = nextText.trimStart();
            if (withSpace) {
                const needsSpace =
                    joined.length > 0 &&
                    firstTrimmed.length > 0 &&
                    !/\s$/.test(joined) &&
                    !/^[)\]}>,.;:]/.test(firstTrimmed);
                if (needsSpace) joined += " ";
            }
            joined += firstTrimmed;
        } else {
            joined += nextText.trimStart();
        }
    }
    return {
        text: joined,
        lastLine,
        cursor: {
            line: startLine,
            column: joined.length,
        },
    };
};

export const lineStart = (line: number): VimPosition => ({
    line,
    column: 1,
});

export const lineFirstNonBlankPosition = (
    adapter: VimEditorAdapter,
    line: number,
): VimPosition => ({
    line,
    column: firstNonBlankColumn(adapter.getLine(line)),
});
