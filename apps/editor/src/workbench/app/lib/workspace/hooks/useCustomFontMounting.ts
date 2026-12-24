/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect } from "react";
import { createBundledFontFaces } from "../../../../../renderer/shared/lib/assets/bundledFonts";
import { type CustomFont } from "../../../../../shared/core/settings";
import { escapeCssString } from "../../util/appPath";

interface CustomFontMountingOptions {
    availableFonts: CustomFont[];
    customFonts: CustomFont[];
}

export const useCustomFontMounting = ({
    availableFonts,
    customFonts,
}: CustomFontMountingOptions) => {
    useEffect(() => {
        const styleId = "axon-custom-fonts";
        let styleElement = document.getElementById(
            styleId,
        ) as HTMLStyleElement | null;

        if (!styleElement) {
            styleElement = document.createElement("style");
            styleElement.id = styleId;
            document.head.appendChild(styleElement);
        }

        let active = true;
        const allCustomFonts = [...availableFonts, ...customFonts];
        styleElement.textContent = createBundledFontFaces();
        void Promise.all(
            allCustomFonts.map(async (font) => ({
                font,
                url: await window.axon.getLocalAssetUrl(font.path),
            })),
        )
            .then((authorizedFonts) => {
                if (!active || !styleElement) return;
                const customFontFaces = authorizedFonts
                    .map(({ font, url }) => {
                        const family = escapeCssString(font.family);
                        const authorizedUrl = escapeCssString(url);
                        const weight = font.weight
                            ? `font-weight:${font.weight};`
                            : "";
                        const style = font.style
                            ? `font-style:${font.style};`
                            : "";
                        const stretch = font.stretch
                            ? `font-stretch:${font.stretch};`
                            : "";
                        return `@font-face{font-family:"${family}";src:url("${authorizedUrl}");${weight}${style}${stretch}font-display:swap;}`;
                    })
                    .join("\n");
                styleElement.textContent = [
                    createBundledFontFaces(),
                    customFontFaces,
                ]
                    .filter(Boolean)
                    .join("\n");
            })
            .catch((error) => {
                console.error("failed to authorize custom fonts:", error);
            });

        return () => {
            active = false;
        };
    }, [availableFonts, customFonts]);
};
