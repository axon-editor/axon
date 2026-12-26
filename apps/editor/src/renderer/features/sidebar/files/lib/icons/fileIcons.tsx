/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { getActiveIconThemeResolver } from "@axon-editor/renderer/shared/lib/iconTheme/state/activeIconTheme";
import { getCatppuccinIconAsset } from "./iconAssetPaths";

const FALLBACK_FILE_ICON = "_file.svg";
const FALLBACK_FOLDER_ICON = "_folder.svg";
const FALLBACK_FOLDER_OPEN_ICON = "_folder_open.svg";
const DEFAULT_ICON_SIZE = 16;

const SvgIcon = ({
    src,
    size = DEFAULT_ICON_SIZE,
}: {
    src: string;
    size?: number;
}) => (
    <img
        src={src}
        alt=""
        aria-hidden="true"
        style={{
            width: size,
            height: size,
            flexShrink: 0,
            display: "inline-block",
        }}
    />
);

/**
 * Renders the active icon theme's file glyph for a filename. The resolver is
 * installed asynchronously by useActiveIconTheme after extension state loads;
 * until that first ticket response lands, the bundled Catppuccin generic SVG
 * keeps the tree painted instead of showing broken image placeholders. Size is
 * a parameter because inline create rows draw smaller icons than the tree.
 */
export const getFileIcon = (
    filename: string,
    size = DEFAULT_ICON_SIZE,
    languageId?: string | null,
) => {
    const themedUrl = getActiveIconThemeResolver()?.resolveFile(
        filename,
        languageId,
    );
    return (
        <SvgIcon
            src={themedUrl ?? getCatppuccinIconAsset(FALLBACK_FILE_ICON)}
            size={size}
        />
    );
};

/**
 * Renders the active icon theme's folder glyph. Expanded folders use the
 * theme's open-folder definition, with the bundled Catppuccin fallback keeping
 * the first render stable before the extension host answers with asset URLs.
 */
export const getFolderIcon = (
    name: string,
    expanded: boolean,
    size = DEFAULT_ICON_SIZE,
    isRoot = false,
) => {
    const themedUrl = getActiveIconThemeResolver()?.resolveFolder(
        name,
        expanded,
        isRoot,
    );
    const fallbackIcon = expanded
        ? FALLBACK_FOLDER_OPEN_ICON
        : FALLBACK_FOLDER_ICON;
    return (
        <SvgIcon
            src={themedUrl ?? getCatppuccinIconAsset(fallbackIcon)}
            size={size}
        />
    );
};
