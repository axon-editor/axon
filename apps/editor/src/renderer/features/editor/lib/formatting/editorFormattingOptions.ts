/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type * as monaco from "monaco-editor";
import type { EditorSettings } from "@axon-editor/shared/core/settings";

type EditorFormattingSettings = Pick<
    EditorSettings,
    | "bracketPairGuidesEnabled"
    | "bracketPairHorizontalGuidesEnabled"
    | "codePaddingLeft"
    | "highlightActiveIndentationGuide"
    | "indentationGuidesEnabled"
>;

export function createEditorFormattingOptions(
    settings: EditorFormattingSettings,
): monaco.editor.IEditorOptions {
    const bracketGuidesVisible = settings.bracketPairGuidesEnabled
        ? settings.indentationGuidesEnabled
            ? true
            : "active"
        : false;
    // Hot reload can hand this builder an older settings object. A missing value
    // keeps the quiet default instead of reintroducing the box rails.
    const horizontalBracketGuidesVisible =
        bracketGuidesVisible === false ||
        settings.bracketPairHorizontalGuidesEnabled !== true
            ? false
            : bracketGuidesVisible;

    // I use Monaco's active-only bracket mode when normal indentation guides are
    // hidden. This removes the permanent vertical rails while preserving the
    // current function or block boundary from its opening bracket to its close.
    return {
        guides: {
            indentation: settings.indentationGuidesEnabled,
            highlightActiveIndentation:
                settings.indentationGuidesEnabled &&
                settings.highlightActiveIndentationGuide
                    ? "always"
                    : false,
            bracketPairs: bracketGuidesVisible,
            bracketPairsHorizontal: horizontalBracketGuidesVisible,
            highlightActiveBracketPair: settings.bracketPairGuidesEnabled,
        },
        lineDecorationsWidth: settings.codePaddingLeft,
    };
}
