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

describe("Vim modes", () => {
    it("enters insert at the cursor and leaves with Escape", () => {
        const state = createVimState();
        const test = createTestAdapter("hello");
        test.setPosition({ line: 1, column: 3 });

        pressKey(state, test.adapter, "i");
        expect(state.mode).toBe("insert");
        expect(test.getPosition()).toEqual({ line: 1, column: 3 });

        pressKey(state, test.adapter, "Escape");
        expect(state.mode).toBe("normal");
        expect(test.getPosition()).toEqual({ line: 1, column: 2 });
    });

    it("supports the standard insert entry keys", () => {
        const state = createVimState();
        const test = createTestAdapter("hello");
        test.setPosition({ line: 1, column: 2 });

        pressKey(state, test.adapter, "I");
        expect(state.mode).toBe("insert");
        expect(test.getPosition()).toEqual({ line: 1, column: 1 });
        pressKey(state, test.adapter, "Escape");

        pressKey(state, test.adapter, "a");
        expect(test.getPosition()).toEqual({ line: 1, column: 2 });
        pressKey(state, test.adapter, "Escape");

        pressKey(state, test.adapter, "A");
        expect(state.mode).toBe("insert");
        expect(test.getPosition()).toEqual({ line: 1, column: 6 });
        pressKey(state, test.adapter, "Escape");

        pressKey(state, test.adapter, "o");
        expect(state.mode).toBe("insert");
        expect(test.getText()).toBe("hello\n");
        expect(test.getPosition().line).toBe(2);
        pressKey(state, test.adapter, "Escape");

        pressKey(state, test.adapter, "O");
        expect(state.mode).toBe("insert");
        expect(test.getText()).toBe("hello\n\n");
        expect(test.getPosition()).toEqual({ line: 2, column: 1 });
    });

    it("lets ordinary insert keys pass through to Monaco", () => {
        const state = createVimState();
        const test = createTestAdapter("");
        pressKey(state, test.adapter, "i");

        const result = pressKey(state, test.adapter, "h");
        expect(result.handled).toBe(false);
        expect(state.mode).toBe("insert");
        expect(test.getText()).toBe("");
    });

    it("ignores modifier chords and IME composition", () => {
        const state = createVimState();
        const test = createTestAdapter("hello");

        expect(
            pressKey(state, test.adapter, "s", { ctrlKey: true }).handled,
        ).toBe(false);
        expect(
            pressKey(state, test.adapter, "s", { metaKey: true }).handled,
        ).toBe(false);
        expect(
            pressKey(state, test.adapter, "a", { altKey: true }).handled,
        ).toBe(false);
        expect(
            pressKey(state, test.adapter, "a", { isComposing: true }).handled,
        ).toBe(false);
        expect(state.mode).toBe("normal");
    });

    it("cancels a pending operator with Escape", () => {
        const state = createVimState();
        const test = createTestAdapter("hello");
        pressKey(state, test.adapter, "d");
        expect(state.operator).toBe("d");
        pressKey(state, test.adapter, "Escape");
        expect(state.operator).toBeNull();
        expect(state.mode).toBe("normal");
    });
});

describe("Vim motions", () => {
    it("moves by character and line with counts", () => {
        const state = createVimState();
        const test = createTestAdapter("abc\ndef\nghi");
        test.setPosition({ line: 1, column: 1 });

        pressKey(state, test.adapter, "l");
        expect(test.getPosition()).toEqual({ line: 1, column: 2 });
        pressKeys(state, test.adapter, ["3", "l"]);
        expect(test.getPosition()).toEqual({ line: 1, column: 3 });
        pressKey(state, test.adapter, "j");
        expect(test.getPosition()).toEqual({ line: 2, column: 3 });
        pressKey(state, test.adapter, "G");
        expect(test.getPosition()).toEqual({ line: 3, column: 1 });
        pressKeys(state, test.adapter, ["2", "k"]);
        expect(test.getPosition()).toEqual({ line: 1, column: 1 });
    });

    it("moves by words and lines", () => {
        const state = createVimState();
        const test = createTestAdapter("hello world\nfoo bar");
        test.setPosition({ line: 1, column: 1 });

        pressKey(state, test.adapter, "w");
        expect(test.getPosition()).toEqual({ line: 1, column: 7 });
        pressKey(state, test.adapter, "w");
        expect(test.getPosition()).toEqual({ line: 2, column: 1 });
        pressKey(state, test.adapter, "e");
        expect(test.getPosition()).toEqual({ line: 2, column: 3 });
        pressKey(state, test.adapter, "b");
        expect(test.getPosition()).toEqual({ line: 2, column: 1 });
        pressKey(state, test.adapter, "b");
        expect(test.getPosition()).toEqual({ line: 1, column: 7 });
        pressKey(state, test.adapter, "e");
        expect(test.getPosition()).toEqual({ line: 1, column: 11 });
    });

    it("moves to line starts, ends, and file bounds", () => {
        const state = createVimState();
        const test = createTestAdapter("  hello\nworld\nlast");
        test.setPosition({ line: 1, column: 6 });

        pressKey(state, test.adapter, "^");
        expect(test.getPosition()).toEqual({ line: 1, column: 3 });
        pressKey(state, test.adapter, "$");
        expect(test.getPosition()).toEqual({ line: 1, column: 7 });
        pressKey(state, test.adapter, "0");
        expect(test.getPosition()).toEqual({ line: 1, column: 1 });
        pressKey(state, test.adapter, "g");
        pressKey(state, test.adapter, "g");
        expect(test.getPosition()).toEqual({ line: 1, column: 3 });
        pressKey(state, test.adapter, "G");
        expect(test.getPosition()).toEqual({ line: 3, column: 1 });
        pressKeys(state, test.adapter, ["2", "G"]);
        expect(test.getPosition()).toEqual({ line: 2, column: 1 });
        pressKeys(state, test.adapter, ["1", "g", "g"]);
        expect(test.getPosition()).toEqual({ line: 1, column: 3 });
    });

    it("finds characters and repeats with semicolon and comma", () => {
        const state = createVimState();
        const test = createTestAdapter("a,b,c,d");
        test.setPosition({ line: 1, column: 1 });

        pressKey(state, test.adapter, "f");
        pressKey(state, test.adapter, ",");
        expect(test.getPosition()).toEqual({ line: 1, column: 2 });
        pressKey(state, test.adapter, ";");
        expect(test.getPosition()).toEqual({ line: 1, column: 4 });
        pressKey(state, test.adapter, ",");
        expect(test.getPosition()).toEqual({ line: 1, column: 2 });
    });

    it("moves with arrow keys", () => {
        const state = createVimState();
        const test = createTestAdapter("abc\ndef");
        test.setPosition({ line: 1, column: 2 });

        pressKey(state, test.adapter, "ArrowRight");
        expect(test.getPosition()).toEqual({ line: 1, column: 3 });
        pressKey(state, test.adapter, "ArrowDown");
        expect(test.getPosition()).toEqual({ line: 2, column: 3 });
        pressKey(state, test.adapter, "ArrowLeft");
        expect(test.getPosition()).toEqual({ line: 2, column: 2 });
        pressKey(state, test.adapter, "ArrowUp");
        expect(test.getPosition()).toEqual({ line: 1, column: 2 });
    });

    it("wraps arrows across line ends and empty lines", () => {
        const state = createVimState();
        const test = createTestAdapter("abc\n\ndef");
        test.setPosition({ line: 1, column: 3 });

        pressKey(state, test.adapter, "ArrowRight");
        expect(test.getPosition()).toEqual({ line: 1, column: 4 });
        pressKey(state, test.adapter, "ArrowRight");
        expect(test.getPosition()).toEqual({ line: 2, column: 1 });
        pressKey(state, test.adapter, "ArrowRight");
        expect(test.getPosition()).toEqual({ line: 3, column: 1 });
        pressKey(state, test.adapter, "ArrowLeft");
        expect(test.getPosition()).toEqual({ line: 2, column: 1 });
        pressKey(state, test.adapter, "ArrowLeft");
        expect(test.getPosition()).toEqual({ line: 1, column: 4 });
        pressKey(state, test.adapter, "ArrowLeft");
        expect(test.getPosition()).toEqual({ line: 1, column: 3 });
    });
});
