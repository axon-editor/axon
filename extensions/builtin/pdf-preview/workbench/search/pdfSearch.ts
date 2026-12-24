/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Search is split between text-content counting (used by the toolbar and page
// navigation) and DOM range generation (used by the text layer). Counting the
// extracted strings up front keeps navigation available before a page scrolls
// into view; ranges are only created for pages that actually mounted their
// text layer so a long PDF never holds every highlight node at once.

export const MAX_PDF_SEARCH_MATCHES = 500;

const SEARCH_HIGHLIGHT_NAME = "axon-pdf-search-match";
const ACTIVE_SEARCH_HIGHLIGHT_NAME = "axon-pdf-search-active";

const highlightRanges = new Map<
    symbol,
    { ranges: Range[]; activeRange: Range | null }
>();

const supportsCssHighlights = () =>
    typeof CSS !== "undefined" &&
    Boolean(CSS.highlights) &&
    typeof Highlight !== "undefined";

const syncSearchHighlights = () => {
    if (!supportsCssHighlights()) return;
    const allMatches = new Highlight();
    const activeMatch = new Highlight();
    for (const entry of highlightRanges.values()) {
        for (const range of entry.ranges) allMatches.add(range);
        if (entry.activeRange) activeMatch.add(entry.activeRange);
    }
    CSS.highlights.set(SEARCH_HIGHLIGHT_NAME, allMatches);
    CSS.highlights.set(ACTIVE_SEARCH_HIGHLIGHT_NAME, activeMatch);
};

export const setPdfSearchHighlights = (
    owner: symbol,
    ranges: Range[],
    activeRange: Range | null,
) => {
    if (!supportsCssHighlights()) return;
    highlightRanges.set(owner, { ranges, activeRange });
    syncSearchHighlights();
};

export const clearPdfSearchHighlights = (owner: symbol) => {
    if (!supportsCssHighlights()) return;
    if (!highlightRanges.delete(owner)) return;
    syncSearchHighlights();
};

const findMatchIndexes = (text: string, query: string) => {
    const needle = query.toLowerCase();
    if (!needle) return [];
    const haystack = text.toLowerCase();
    const indexes: number[] = [];
    let searchFrom = 0;
    while (searchFrom <= haystack.length - needle.length) {
        const matchIndex = haystack.indexOf(needle, searchFrom);
        if (matchIndex === -1) break;
        indexes.push(matchIndex);
        searchFrom = matchIndex + needle.length;
    }
    return indexes;
};

export const countPdfTextMatches = (text: string, query: string) => {
    return findMatchIndexes(text, query).length;
};

export const findPageForPdfMatch = (
    pageMatchCounts: number[],
    matchIndex: number,
) => {
    let remaining = matchIndex;
    for (
        let pageIndex = 0;
        pageIndex < pageMatchCounts.length;
        pageIndex += 1
    ) {
        const count = pageMatchCounts[pageIndex] ?? 0;
        if (remaining < count) return pageIndex + 1;
        remaining -= count;
    }
    return null;
};

export const getPdfMatchRanges = (
    container: HTMLElement,
    query: string,
    maxMatches: number,
) => {
    const needleLength = query.trim().length;
    if (needleLength === 0 || maxMatches <= 0) return [];
    const ranges: Range[] = [];
    const spans = container.querySelectorAll<HTMLElement>(
        "span[role='presentation']",
    );
    for (const span of spans) {
        if (ranges.length >= maxMatches) break;
        const textNode = span.firstChild;
        if (!textNode || textNode.nodeType !== Node.TEXT_NODE) continue;
        const text = textNode.textContent ?? "";
        for (const matchIndex of findMatchIndexes(text, query)) {
            if (ranges.length >= maxMatches) break;
            const range = document.createRange();
            range.setStart(textNode, matchIndex);
            range.setEnd(textNode, matchIndex + needleLength);
            ranges.push(range);
        }
    }
    return ranges;
};
