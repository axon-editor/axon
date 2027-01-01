/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type VimEditorAdapter,
    type VimPosition,
    type VimRange,
} from "../contract/vimTypes";
import { type PendingTextObject } from "../engine/vimState";

const WORD_CHARACTER = /[\p{L}\p{N}_]/u;
const WHITESPACE = /\s/;

const isWhitespace = (character: string) => WHITESPACE.test(character);
const charClass = (character: string, bigWord: boolean) => {
    if (isWhitespace(character)) return 0;
    if (bigWord) return 1;
    return WORD_CHARACTER.test(character) ? 1 : 2;
};

interface PairDefinition {
    open: string;
    close: string;
}

const PAIRS: Record<string, PairDefinition> = {
    "(": { open: "(", close: ")" },
    ")": { open: "(", close: ")" },
    b: { open: "(", close: ")" },
    "[": { open: "[", close: "]" },
    "]": { open: "[", close: "]" },
    "{": { open: "{", close: "}" },
    "}": { open: "{", close: "}" },
    B: { open: "{", close: "}" },
    "<": { open: "<", close: ">" },
    ">": { open: "<", close: ">" },
};

const wordRange = (
    adapter: VimEditorAdapter,
    position: VimPosition,
    scope: PendingTextObject,
    bigWord: boolean,
): VimRange => {
    const text = adapter.getLine(position.line);
    if (text.length === 0) {
        return {
            start: { line: position.line, column: 1 },
            end: { line: position.line, column: 1 },
        };
    }

    const cursorIndex = Math.min(position.column - 1, text.length - 1);
    const cls = charClass(text[cursorIndex], bigWord);
    let start = cursorIndex;
    let end = cursorIndex + 1;

    if (cls !== 0) {
        while (
            start > 0 &&
            charClass(text[start - 1], bigWord) === cls
        ) {
            start -= 1;
        }
        while (end < text.length && charClass(text[end], bigWord) === cls) {
            end += 1;
        }
    } else {
        // Whitespace is itself a valid inner object in Vim. Around expands to
        // the nearest non-whitespace run only if one touches the cursor run;
        // otherwise selecting the whitespace run is the least surprising result.
        while (start > 0 && charClass(text[start - 1], bigWord) === 0) {
            start -= 1;
        }
        while (end < text.length && charClass(text[end], bigWord) === 0) {
            end += 1;
        }
    }

    if (scope === "around" && cls !== 0) {
        let trailing = end;
        while (
            trailing < text.length &&
            charClass(text[trailing], bigWord) === 0
        ) {
            trailing += 1;
        }
        if (trailing > end) {
            end = trailing;
        } else {
            while (
                start > 0 &&
                charClass(text[start - 1], bigWord) === 0
            ) {
                start -= 1;
            }
        }
    }

    return {
        start: { line: position.line, column: start + 1 },
        end: { line: position.line, column: end + 1 },
    };
};

const quoteRange = (
    adapter: VimEditorAdapter,
    position: VimPosition,
    scope: PendingTextObject,
    quote: string,
): VimRange | null => {
    const text = adapter.getLine(position.line);
    const cursorIndex = position.column - 1;
    const quotes: number[] = [];
    for (let index = 0; index < text.length; index += 1) {
        if (text[index] === quote) quotes.push(index);
    }
    if (quotes.length < 2) return null;

    let pairIndex = -1;
    for (let index = 0; index + 1 < quotes.length; index += 2) {
        const open = quotes[index];
        const close = quotes[index + 1];
        if (cursorIndex <= close && (cursorIndex >= open || cursorIndex < close)) {
            pairIndex = index;
            if (cursorIndex <= close && cursorIndex >= open) break;
        }
    }
    if (pairIndex === -1) pairIndex = 0;

    const open = quotes[pairIndex];
    const close = quotes[pairIndex + 1];
    const start = scope === "around" ? open : open + 1;
    const end = scope === "around" ? close + 1 : close;
    return {
        start: { line: position.line, column: start + 1 },
        end: { line: position.line, column: end + 1 },
    };
};

const bracketRange = (
    adapter: VimEditorAdapter,
    position: VimPosition,
    scope: PendingTextObject,
    pair: PairDefinition,
): VimRange | null => {
    const text = adapter.getLine(position.line);
    const cursorIndex = Math.min(position.column - 1, text.length - 1);
    if (cursorIndex < 0) return null;

    let openIndex = -1;
    let depth = 0;
    for (let index = cursorIndex; index >= 0; index -= 1) {
        const character = text[index];
        if (character === pair.close) {
            depth += 1;
        } else if (character === pair.open) {
            if (depth === 0) {
                openIndex = index;
                break;
            }
            depth -= 1;
        }
    }
    if (openIndex === -1) return null;

    let closeIndex = -1;
    depth = 0;
    for (let index = openIndex + 1; index < text.length; index += 1) {
        const character = text[index];
        if (character === pair.open) {
            depth += 1;
        } else if (character === pair.close) {
            if (depth === 0) {
                closeIndex = index;
                break;
            }
            depth -= 1;
        }
    }
    if (closeIndex === -1) return null;

    const start = scope === "around" ? openIndex : openIndex + 1;
    const end = scope === "around" ? closeIndex + 1 : closeIndex;
    return {
        start: { line: position.line, column: start + 1 },
        end: { line: position.line, column: end + 1 },
    };
};

export const resolveTextObjectRange = (
    adapter: VimEditorAdapter,
    position: VimPosition,
    scope: PendingTextObject,
    objectKey: string,
): VimRange | null => {
    switch (objectKey) {
        case "w":
            return wordRange(adapter, position, scope, false);
        case "W":
            return wordRange(adapter, position, scope, true);
        case '"':
        case "'":
        case "`":
            return quoteRange(adapter, position, scope, objectKey);
        default: {
            const pair = PAIRS[objectKey];
            if (!pair) return null;
            return bracketRange(adapter, position, scope, pair);
        }
    }
};
