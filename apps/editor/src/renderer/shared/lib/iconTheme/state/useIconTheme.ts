/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useSyncExternalStore } from "react";
import { getIconThemeVersion, subscribeIconTheme } from "./activeIconTheme";

/**
 * Subscribes a component to icon theme changes. Components that draw file or
 * folder icons call this once so async asset tickets and settings changes
 * trigger a repaint while getFileIcon remains a plain render helper usable from
 * extension bundles without React context.
 */
export const useIconThemeVersion = () =>
    useSyncExternalStore(
        subscribeIconTheme,
        getIconThemeVersion,
        getIconThemeVersion,
    );
