/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { createVimState } from "../../lib/vim/engine/vimState";
import {
    createTestAdapter,
    pressKey,
    pressKeys,
} from "./vimTestAdapter";

describe("Vim editing operators", () => {
    it("deletes characters with x and a count", () => {
        const state = createVimState();
        const test = createTestAdapter("abcdef");

        pressKeys(state, test.adapter, ["3", "x"]);
        expect(test.getText()).toBe("def");
        expect(test.getPosition()).toEqual({ line: 1, column: 1 });
    });

    it("deletes, yanks, and pastes lines", () => {
        const state = createVimState();
        const test = createTestAdapter("one\ntwo\nthree");
        test.setPosition({ line: 2, column: 1 });

        pressKeys(state, test.adapter, ["d", "d"]);
        expect(test.getText()).toBe("one\nthree");
        expect(test.getRegister()).toEqual({
            text: "two",
            linewise: true,
        });

        pressKey(state, test.adapter, "p");
        expect(test.getText()).toBe("one\nthree\ntwo");
        expect(test.getPosition().line).toBe(3);
    });

    it("yanks and pastes multiple lines with a count", () => {
        const state = createVimState();
        const test = createTestAdapter("a\nb\nc");

        pressKeys(state, test.adapter, ["2", "y", "y"]);
        expect(test.getText()).toBe("a\nb\nc");
        expect(test.getRegister()).toEqual({
            text: "a\nb",
            linewise: true,
        });

        pressKey(state, test.adapter, "p");
        expect(test.getText()).toBe("a\na\nb\nb\nc");
    });

    it("deletes words and to end of line", () => {
        const state = createVimState();
        const test = createTestAdapter("hello world");

        pressKeys(state, test.adapter, ["d", "w"]);
        expect(test.getText()).toBe("world");
        expect(test.getRegister().text).toBe("hello ");

        const second = createTestAdapter("hello");
        second.setPosition({ line: 1, column: 2 });
        pressKeys(state, second.adapter, ["d", "$"]);
        expect(second.getText()).toBe("h");
        expect(second.getPosition()).toEqual({ line: 1, column: 1 });
    });

    it("changes inside a word and enters insert mode", () => {
        const state = createVimState();
        const test = createTestAdapter("hello world");
        test.setPosition({ line: 1, column: 7 });

        pressKeys(state, test.adapter, ["c", "i", "w"]);
        expect(state.mode).toBe("insert");
        expect(test.getText()).toBe("hello ");
        expect(test.getRegister().text).toBe("world");
    });

    it("deletes inside quotes and around brackets", () => {
        const state = createVimState();
        const quoted = createTestAdapter('say "hello" ok');
        quoted.setPosition({ line: 1, column: 7 });

        pressKeys(state, quoted.adapter, ["d", "i", '"']);
        expect(quoted.getText()).toBe('say "" ok');
        expect(quoted.getRegister().text).toBe("hello");

        const brackets = createTestAdapter("call(foo, bar)");
        brackets.setPosition({ line: 1, column: 7 });
        pressKeys(state, brackets.adapter, ["y", "a", "("]);
        expect(brackets.getRegister().text).toBe("(foo, bar)");
    });

    it("joins and indents lines", () => {
        const state = createVimState();
        const test = createTestAdapter("foo\nbar\nbaz");
        pressKey(state, test.adapter, "J");
        expect(test.getText()).toBe("foo bar\nbaz");

        const indent = createTestAdapter("a");
        pressKeys(state, indent.adapter, [">", ">"]);
        expect(indent.getText()).toBe("    a");
        pressKeys(state, indent.adapter, ["<", "<"]);
        expect(indent.getText()).toBe("a");
    });

    it("replaces and toggles characters", () => {
        const state = createVimState();
        const replace = createTestAdapter("abc");
        replace.setPosition({ line: 1, column: 2 });
        pressKeys(state, replace.adapter, ["r", "x"]);
        expect(replace.getText()).toBe("axc");
        expect(replace.getPosition()).toEqual({ line: 1, column: 2 });

        const toggle = createTestAdapter("abc");
        pressKey(state, toggle.adapter, "~");
        expect(toggle.getText()).toBe("Abc");
        expect(toggle.getPosition()).toEqual({ line: 1, column: 2 });
    });

    it("undoes and redoes edits", () => {
        const state = createVimState();
        const test = createTestAdapter("abc");

        pressKey(state, test.adapter, "x");
        expect(test.getText()).toBe("bc");
        pressKey(state, test.adapter, "u");
        expect(test.getText()).toBe("abc");
        pressKey(state, test.adapter, "r", { ctrlKey: true });
        expect(test.getText()).toBe("bc");
    });

    it("blocks edits in read-only editors but allows yanking", () => {
        const state = createVimState();
        const test = createTestAdapter("hello", { readOnly: true });

        pressKey(state, test.adapter, "x");
        expect(test.getText()).toBe("hello");
        pressKey(state, test.adapter, "i");
        expect(state.mode).toBe("normal");
        pressKeys(state, test.adapter, ["y", "l"]);
        expect(test.getRegister().text).toBe("h");
    });
});

describe("Vim visual mode", () => {
    it("selects, deletes, and returns to normal mode", () => {
        const state = createVimState();
        const test = createTestAdapter("hello world");

        pressKeys(state, test.adapter, ["v", "l", "l", "d"]);
        expect(test.getText()).toBe("lo world");
        expect(state.mode).toBe("normal");
        expect(test.getRegister().text).toBe("hel");
    });

    it("deletes visual lines with V", () => {
        const state = createVimState();
        const test = createTestAdapter("a\nb\nc");
        test.setPosition({ line: 2, column: 1 });

        pressKeys(state, test.adapter, ["V", "d"]);
        expect(test.getText()).toBe("a\nc");
        expect(state.mode).toBe("normal");
    });

    it("indents and changes case in visual mode", () => {
        const state = createVimState();
        const indent = createTestAdapter("a\nb");
        pressKeys(state, indent.adapter, ["V", "j", ">"]);
        expect(indent.getText()).toBe("    a\n    b");

        const casing = createTestAdapter("abc");
        pressKeys(state, casing.adapter, ["v", "l", "U"]);
        expect(casing.getText()).toBe("ABc");
    });

    it("selects text objects in visual mode", () => {
        const state = createVimState();
        const test = createTestAdapter("hello world");
        test.setPosition({ line: 1, column: 7 });

        pressKeys(state, test.adapter, ["v", "i", "w", "d"]);
        expect(test.getText()).toBe("hello ");
        expect(state.mode).toBe("normal");
    });

    it("extends visual selection with arrow keys across lines", () => {
        const state = createVimState();
        const test = createTestAdapter("abc\ndef");
        test.setPosition({ line: 1, column: 3 });

        pressKey(state, test.adapter, "v");
        pressKey(state, test.adapter, "ArrowRight");
        expect(state.visualActive).toEqual({ line: 1, column: 4 });
        pressKey(state, test.adapter, "ArrowRight");
        expect(state.visualActive).toEqual({ line: 2, column: 1 });
        pressKey(state, test.adapter, "d");
        expect(test.getText()).toBe("abef");
    });

    it("handles visual yank, paste, and object swap", () => {
        const state = createVimState();
        const test = createTestAdapter("abcdef");
        test.setPosition({ line: 1, column: 2 });

        pressKeys(state, test.adapter, ["v", "l", "o", "y"]);
        expect(test.getRegister().text).toBe("bc");
        expect(state.mode).toBe("normal");

        pressKey(state, test.adapter, "p");
        expect(test.getText()).toBe("abbccdef");
    });
});
