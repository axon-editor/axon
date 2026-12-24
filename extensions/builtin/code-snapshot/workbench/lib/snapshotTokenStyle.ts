/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ExtensionThemeSyntaxStyle } from "@axon-editor/shared/extensions/extensions";
import {
    createDefaultCaptureEntries,
    createLayeredCaptureStyleMap,
    findCapturesForMonacoToken,
    resolveCaptureStyle,
} from "@axon-editor/renderer/shared/themes/appearance/captureRegistry";
import { createExtensionSyntaxThemeEntries } from "@axon-editor/renderer/shared/themes/syntax/syntaxTheme";
import type { ThemeTokenMap } from "@axon-editor/renderer/shared/themes/types";

export interface SnapshotTokenStyle {
    color: string;
    fontStyle: string;
    fontWeight: string;
}

export function createSnapshotTokenStyleResolver(
    themeTokens: ThemeTokenMap,
    themeSyntax: Record<string, ExtensionThemeSyntaxStyle>,
) {
    const styles = createLayeredCaptureStyleMap([
        createDefaultCaptureEntries(themeTokens),
        createExtensionSyntaxThemeEntries(themeSyntax),
    ]);

    // I resolve snapshot colors through Monaco's capture table instead of
    // treating tokenizer names as CSS classes. Values such as `string.key.json`
    // and `identifier.function.ts` are semantic names, so looking for matching
    // DOM classes previously collapsed most exports to the plain foreground.
    // I build these entries once per render to avoid rebuilding the same active
    // theme table whenever a snapshot contains several token classes.
    return (monacoToken: string): SnapshotTokenStyle => {
        const capture =
            findCapturesForMonacoToken(monacoToken)[0]?.capture ?? "primary";
        const style = resolveCaptureStyle(capture, styles)?.style ?? null;
        const fontStyles = new Set(
            style?.fontStyle?.split(/\s+/).filter(Boolean),
        );
        const fontWeight = style?.fontWeight;

        return {
            color: style?.color ?? themeTokens["editor.foreground"],
            fontStyle: fontStyles.has("italic") ? "italic" : "normal",
            // Theme captures carry weight in `fontWeight`; `fontStyle` only ever
            // contains italic/normal. Reading weight from the style string meant every
            // bold capture exported as 400.
            fontWeight:
                typeof fontWeight === "number" &&
                fontWeight >= 1 &&
                fontWeight <= 1_000
                    ? String(fontWeight)
                    : fontWeight === "bold" || fontWeight === "bolder"
                      ? "700"
                      : typeof fontWeight === "string" &&
                          /^[1-9]00$/.test(fontWeight)
                        ? fontWeight
                        : "400",
        };
    };
}
