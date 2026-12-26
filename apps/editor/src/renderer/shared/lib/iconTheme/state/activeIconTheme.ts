/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ResolvedExtensionIconTheme } from "../../../../../shared/extensions/extensions";
import {
    createIconThemeResolver,
    type IconThemeResolver,
} from "../resolver/iconThemeResolver";

// File icons are called from plain render helpers deep inside the sidebar and
// search extensions, so the active resolver lives in a module store instead of
// requiring a React context at every icon call site. Components subscribe with
// useIconThemeVersion so selecting a theme repaints without remounting the tree.
let activeResolver: IconThemeResolver | null = null;
let activeVersion = 0;
const listeners = new Set<() => void>();

const notify = () => {
    listeners.forEach((listener) => listener());
};

/**
 * Registers a repaint callback for icon consumers. Returns the cleanup for
 * useSyncExternalStore so unmounted trees stop receiving notifications.
 */
export const subscribeIconTheme = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const getIconThemeVersion = () => activeVersion;

export const getActiveIconThemeResolver = () => activeResolver;

/**
 * Atomically swaps the resolver used by synchronous file icon render helpers.
 * Asset URLs are minted before this call because every icon render happens
 * synchronously; replacing the resolver in one step prevents rows from mixing
 * old and new theme SVGs during a settings change.
 */
export const installActiveIconTheme = (
    theme: ResolvedExtensionIconTheme,
    assetUrls: Record<string, string>,
) => {
    activeResolver = createIconThemeResolver(theme, assetUrls);
    activeVersion += 1;
    notify();
};

/**
 * Drops the active resolver when no icon theme is available, for example after
 * the last icon theme extension is disabled or removed. The version still
 * increments so rendered rows repaint and fall back to the bundled Catppuccin
 * generic glyphs instead of keeping stale asset tickets.
 */
export const clearActiveIconTheme = () => {
    if (!activeResolver) return;
    activeResolver = null;
    activeVersion += 1;
    notify();
};
