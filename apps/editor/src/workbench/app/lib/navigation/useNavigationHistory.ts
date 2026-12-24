/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect, useRef, useState } from "react";

const MAX_NAVIGATION_ENTRIES = 100;
const NAVIGATION_SETTLE_DELAY_MS = 450;
const MIN_LINE_DISTANCE_FOR_SAME_FILE = 3;

interface NavigationEntry {
    path: string;
    line: number;
    column: number;
}

interface Options {
    activePath: string | null;
    activeLine: number;
    activeColumn: number;
    onNavigate: (entry: NavigationEntry) => void;
}

/**
 * Keeps file navigation separate from tab order. Tabs describe what is open;
 * this history describes where the user actually moved, so back/forward can
 * return to a previous working context without rearranging the workbench.
 */
export function useNavigationHistory({
    activePath,
    activeLine,
    activeColumn,
    onNavigate,
}: Options) {
    const entriesRef = useRef<NavigationEntry[]>([]);
    const indexRef = useRef(-1);
    const suppressRecordRef = useRef(false);
    const lastLocationRef = useRef<NavigationEntry | null>(null);
    const [, refresh] = useState(0);

    useEffect(() => {
        if (!activePath) return;

        const nextLocation = {
            path: activePath,
            line: activeLine,
            column: activeColumn,
        };

        if (suppressRecordRef.current) {
            suppressRecordRef.current = false;
            lastLocationRef.current = nextLocation;
            refresh((value) => value + 1);
            return;
        }

        const previousLocation = lastLocationRef.current;
        if (
            previousLocation?.path === nextLocation.path &&
            Math.abs(previousLocation.line - nextLocation.line) <
                MIN_LINE_DISTANCE_FOR_SAME_FILE
        ) {
            return;
        }

        const recordTimer = window.setTimeout(() => {
            const currentEntries = entriesRef.current;
            const currentEntry = currentEntries[indexRef.current];
            if (
                currentEntry?.path === nextLocation.path &&
                currentEntry.line === nextLocation.line
            ) {
                return;
            }

            const nextEntries = currentEntries
                .slice(0, indexRef.current + 1)
                .filter(
                    (entry) =>
                        entry.path !== nextLocation.path ||
                        entry.line !== nextLocation.line,
                );
            nextEntries.push(nextLocation);
            entriesRef.current = nextEntries.slice(-MAX_NAVIGATION_ENTRIES);
            indexRef.current = entriesRef.current.length - 1;
            lastLocationRef.current = nextLocation;
            refresh((value) => value + 1);
        }, NAVIGATION_SETTLE_DELAY_MS);

        return () => window.clearTimeout(recordTimer);
    }, [activeColumn, activeLine, activePath]);

    const navigate = useCallback(
        (direction: -1 | 1) => {
            const nextIndex = indexRef.current + direction;
            const nextEntry = entriesRef.current[nextIndex];
            if (!nextEntry) return;

            indexRef.current = nextIndex;
            suppressRecordRef.current = true;
            refresh((value) => value + 1);
            onNavigate(nextEntry);
        },
        [onNavigate],
    );
    const goBack = useCallback(() => navigate(-1), [navigate]);
    const goForward = useCallback(() => navigate(1), [navigate]);

    return {
        canGoBack: indexRef.current > 0,
        canGoForward:
            indexRef.current >= 0 &&
            indexRef.current < entriesRef.current.length - 1,
        goBack,
        goForward,
    };
}
