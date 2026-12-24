/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import {
    clearPdfSearchHighlights,
    countPdfTextMatches,
    findPageForPdfMatch,
    getPdfMatchRanges,
    setPdfSearchHighlights,
} from "./pdfSearch";

describe("countPdfTextMatches", () => {
    it("counts case-insensitive non-overlapping matches", () => {
        expect(countPdfTextMatches("Hello hello HELLO", "hello")).toBe(3);
        expect(countPdfTextMatches("aaaa", "aa")).toBe(2);
        expect(countPdfTextMatches("nothing", "zzz")).toBe(0);
    });
});

describe("findPageForPdfMatch", () => {
    it("maps a global match index to its page number", () => {
        const counts = [0, 2, 3];
        expect(findPageForPdfMatch(counts, 0)).toBe(2);
        expect(findPageForPdfMatch(counts, 1)).toBe(2);
        expect(findPageForPdfMatch(counts, 2)).toBe(3);
        expect(findPageForPdfMatch(counts, 4)).toBe(3);
        expect(findPageForPdfMatch(counts, 5)).toBeNull();
    });
});

describe("getPdfMatchRanges", () => {
    it("builds ranges inside text-layer spans and respects the limit", () => {
        const layer = document.createElement("div");
        const first = document.createElement("span");
        first.setAttribute("role", "presentation");
        first.textContent = "Alpha beta alpha";
        const second = document.createElement("span");
        second.setAttribute("role", "presentation");
        second.textContent = "ALPHA";
        layer.append(first, second);

        const allRanges = getPdfMatchRanges(layer, "alpha", 10);
        expect(allRanges).toHaveLength(3);
        expect(allRanges.map((range) => range.toString())).toEqual([
            "Alpha",
            "alpha",
            "ALPHA",
        ]);

        expect(getPdfMatchRanges(layer, "alpha", 2)).toHaveLength(2);
        expect(getPdfMatchRanges(layer, " ", 10)).toEqual([]);
    });

    it("registers and clears custom highlight ranges", () => {
        const owner = Symbol("test");
        const range = document.createRange();
        class FakeHighlight {
            ranges = new Set<Range>();
            add(nextRange: Range) {
                this.ranges.add(nextRange);
            }
        }
        const highlights = new Map<string, FakeHighlight>();
        vi.stubGlobal("Highlight", FakeHighlight);
        vi.stubGlobal("CSS", { highlights });
        setPdfSearchHighlights(owner, [range], range);
        expect(highlights.get("axon-pdf-search-match")?.ranges.has(range)).toBe(
            true,
        );
        expect(
            highlights.get("axon-pdf-search-active")?.ranges.has(range),
        ).toBe(true);
        clearPdfSearchHighlights(owner);
        expect(highlights.get("axon-pdf-search-match")?.ranges.size).toBe(0);
        vi.unstubAllGlobals();
    });
});
