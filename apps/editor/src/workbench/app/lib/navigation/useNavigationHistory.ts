/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect, useRef, useState } from "react";

const MAX_NAVIGATION_ENTRIES = 100;

interface NavigationEntry {
  path: string;
}

interface Options {
  activePath: string | null;
  onNavigate: (path: string) => void;
}

/**
 * Keeps file navigation separate from tab order. Tabs describe what is open;
 * this history describes where the user actually moved, so back/forward can
 * return to a previous working context without rearranging the workbench.
 */
export function useNavigationHistory({ activePath, onNavigate }: Options) {
  const entriesRef = useRef<NavigationEntry[]>([]);
  const indexRef = useRef(-1);
  const suppressRecordRef = useRef(false);
  const lastPathRef = useRef<string | null>(null);
  const [, refresh] = useState(0);

  useEffect(() => {
    if (!activePath) return;

    if (suppressRecordRef.current) {
      suppressRecordRef.current = false;
      lastPathRef.current = activePath;
      refresh((value) => value + 1);
      return;
    }

    if (activePath === lastPathRef.current) return;

    const currentEntries = entriesRef.current;
    const currentEntry = currentEntries[indexRef.current];
    if (currentEntry?.path === activePath) return;

    const nextEntries = currentEntries
      .slice(0, indexRef.current + 1)
      .filter((entry) => entry.path !== activePath);
    nextEntries.push({ path: activePath });
    entriesRef.current = nextEntries.slice(-MAX_NAVIGATION_ENTRIES);
    indexRef.current = entriesRef.current.length - 1;
    lastPathRef.current = activePath;
    refresh((value) => value + 1);
  }, [activePath]);

  const navigate = useCallback(
    (direction: -1 | 1) => {
      const nextIndex = indexRef.current + direction;
      const nextEntry = entriesRef.current[nextIndex];
      if (!nextEntry) return;

      indexRef.current = nextIndex;
      lastPathRef.current = nextEntry.path;
      suppressRecordRef.current = true;
      refresh((value) => value + 1);
      onNavigate(nextEntry.path);
    },
    [onNavigate],
  );
  const goBack = useCallback(() => navigate(-1), [navigate]);
  const goForward = useCallback(() => navigate(1), [navigate]);

  return {
    canGoBack: indexRef.current > 0,
    canGoForward:
      indexRef.current >= 0 && indexRef.current < entriesRef.current.length - 1,
    goBack,
    goForward,
  };
}
