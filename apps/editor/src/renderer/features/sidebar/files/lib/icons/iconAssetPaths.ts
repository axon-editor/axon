/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { publicAsset } from "../../../../../shared/lib/assets/assets";

const CATPPUCCIN_ICON_PUBLIC_BASE =
    "extensions/builtin/icons/catppuccin/assets/";

/**
 * Builds a public URL for the bundled Catppuccin fallback SVGs. The extension
 * host now serves selected themes through axon://extension asset tickets, but
 * the first paint happens before those async tickets resolve and needs a static
 * URL that cannot fail. Keeping this boundary in one helper lets the tree and
 * search extensions share the same first-paint fallback.
 */
export const getCatppuccinIconAsset = (filename: string) => {
    return `${publicAsset(CATPPUCCIN_ICON_PUBLIC_BASE)}${filename}`;
};
