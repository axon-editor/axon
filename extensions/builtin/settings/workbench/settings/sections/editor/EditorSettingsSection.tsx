/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type AxonSettings } from "@axon-editor/shared/core/settings";
import SearchSelect, {
    type SearchSelectItem,
} from "@axon-editor/base/components/SearchSelect";
import {
    EDITOR_CURSOR_BLINKING_ITEMS,
    EDITOR_CURSOR_STYLE_ITEMS,
    FONT_PRESET_ITEMS,
} from "../../lib/data/settingsData";
import SettingsField from "../../controls/layout/SettingsField";
import SettingsNumberSlider from "../../controls/inputs/SettingsNumberSlider";
import SettingsSection from "../../controls/layout/SettingsSection";
import SettingsToggle from "../../controls/inputs/SettingsToggle";

export default function EditorSettingsSection({
    draft,
    editorFontItems,
    onApplyFontPreset,
    onUpdateEditor,
}: {
    draft: AxonSettings;
    editorFontItems: SearchSelectItem<string>[];
    onApplyFontPreset: (presetId: AxonSettings["editor"]["fontPreset"]) => void;
    onUpdateEditor: <K extends keyof AxonSettings["editor"]>(
        key: K,
        value: AxonSettings["editor"][K],
    ) => void;
}) {
    return (
        <SettingsSection
            title="Editor"
            description="Tune code typography, indentation, spacing, and visual nesting guides. Changes apply to open editors automatically."
            compact
        >
            <SettingsField
                rowKey="font-preset"
                label="Font preset"
                description="Applies editor typography without changing the Axon interface font selected in Appearance."
            >
                <SearchSelect
                    value={draft.editor.fontPreset}
                    items={FONT_PRESET_ITEMS}
                    onChange={onApplyFontPreset}
                    ariaLabel="Font preset"
                    placeholder="Search font presets..."
                />
            </SettingsField>

            <SettingsField
                rowKey="editor-font"
                label="Editor font"
                description="Default is Axon Mono, with common coding fonts available."
            >
                <SearchSelect
                    value={draft.editor.fontFamily}
                    items={editorFontItems}
                    onChange={(fontFamily) =>
                        onUpdateEditor("fontFamily", fontFamily)
                    }
                    ariaLabel="Editor font"
                    placeholder="Search editor fonts..."
                />
            </SettingsField>

            <SettingsField
                rowKey="font-size"
                label="Font size"
                description="Allowed range 10-28."
            >
                <SettingsNumberSlider
                    min={10}
                    max={28}
                    value={draft.editor.fontSize}
                    onChange={(value) => onUpdateEditor("fontSize", value)}
                />
            </SettingsField>

            <SettingsField
                rowKey="line-height"
                label="Line height"
                description="Allowed range 14-40."
            >
                <SettingsNumberSlider
                    min={14}
                    max={40}
                    value={draft.editor.lineHeight}
                    onChange={(value) => onUpdateEditor("lineHeight", value)}
                />
            </SettingsField>

            <SettingsField
                rowKey="font-weight"
                label="Font weight"
                description="Allowed range 200-800. Letter spacing stays 0 for predictable code layout."
            >
                <SettingsNumberSlider
                    min={200}
                    max={800}
                    step={50}
                    value={draft.editor.fontWeight}
                    onChange={(value) => onUpdateEditor("fontWeight", value)}
                />
            </SettingsField>

            <SettingsField
                rowKey="font-ligatures"
                label="Ligatures"
                description="Turns font ligatures on or off inside Monaco."
            >
                <SettingsToggle
                    checked={draft.editor.fontLigatures}
                    onChange={(checked) =>
                        onUpdateEditor("fontLigatures", checked)
                    }
                    label={draft.editor.fontLigatures ? "Enabled" : "Disabled"}
                />
            </SettingsField>

            <SettingsField
                rowKey="quick-suggestions"
                label="Quick suggestions"
                description="Shows completion options automatically while you type. Manual completion remains available when disabled."
            >
                <SettingsToggle
                    checked={draft.editor.quickSuggestionsEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("quickSuggestionsEnabled", checked)
                    }
                    label={
                        draft.editor.quickSuggestionsEnabled
                            ? "Enabled"
                            : "Disabled"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="trigger-character-suggestions"
                label="Trigger character suggestions"
                description="Shows completions after language-specific characters such as a dot."
            >
                <SettingsToggle
                    checked={draft.editor.triggerCharacterSuggestionsEnabled}
                    onChange={(checked) =>
                        onUpdateEditor(
                            "triggerCharacterSuggestionsEnabled",
                            checked,
                        )
                    }
                    label={
                        draft.editor.triggerCharacterSuggestionsEnabled
                            ? "Enabled"
                            : "Disabled"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="suggestion-preview"
                label="Suggestion preview text"
                description="Shows the selected completion as faint text ahead of the cursor."
            >
                <SettingsToggle
                    checked={draft.editor.suggestionPreviewEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("suggestionPreviewEnabled", checked)
                    }
                    label={
                        draft.editor.suggestionPreviewEnabled
                            ? "Visible"
                            : "Hidden"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="word-based-suggestions"
                label="Word-based suggestions"
                description="Suggests words already used in matching open files alongside language server completions."
            >
                <SettingsToggle
                    checked={draft.editor.wordBasedSuggestionsEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("wordBasedSuggestionsEnabled", checked)
                    }
                    label={
                        draft.editor.wordBasedSuggestionsEnabled
                            ? "Enabled"
                            : "Disabled"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="tab-size"
                label="Tab size"
                description="Sets indentation width for typing and formatting. Changing it switches to your fixed indentation settings."
            >
                <SettingsNumberSlider
                    min={1}
                    max={8}
                    value={draft.editor.tabSize}
                    onChange={(value) => {
                        onUpdateEditor("tabSize", value);
                        onUpdateEditor("detectIndentation", false);
                    }}
                />
            </SettingsField>

            <SettingsField
                rowKey="insert-spaces"
                label="Indent with spaces"
                description="Uses spaces for new indentation and formatting. Disable this to use tabs; changing it switches to your fixed settings."
            >
                <SettingsToggle
                    checked={draft.editor.insertSpaces}
                    onChange={(checked) => {
                        onUpdateEditor("insertSpaces", checked);
                        onUpdateEditor("detectIndentation", false);
                    }}
                    label={draft.editor.insertSpaces ? "Spaces" : "Tabs"}
                />
            </SettingsField>

            <SettingsField
                rowKey="detect-indentation"
                label="Detect indentation"
                description="Lets Monaco infer indentation from each file. Disable it to enforce the selected tab size and spaces setting everywhere."
            >
                <SettingsToggle
                    checked={draft.editor.detectIndentation}
                    onChange={(checked) =>
                        onUpdateEditor("detectIndentation", checked)
                    }
                    label={
                        draft.editor.detectIndentation
                            ? "Automatic"
                            : "Use my settings"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="code-padding-left"
                label="Code left spacing"
                description="Controls the layout-aware space between the line-number gutter and code. Set it to 0 for no extra space."
            >
                <SettingsNumberSlider
                    min={0}
                    max={64}
                    value={draft.editor.codePaddingLeft}
                    onChange={(value) =>
                        onUpdateEditor("codePaddingLeft", value)
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="code-padding-top"
                label="Code top spacing"
                description="Controls the space above the first line of code. Set it to 0 to start flush with the editor toolbar."
            >
                <SettingsNumberSlider
                    min={0}
                    max={64}
                    value={draft.editor.codePaddingTop}
                    onChange={(value) =>
                        onUpdateEditor("codePaddingTop", value)
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="indentation-guides"
                label="Indentation guides"
                description="Shows or removes the straight vertical lines for indentation levels."
            >
                <SettingsToggle
                    checked={draft.editor.indentationGuidesEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("indentationGuidesEnabled", checked)
                    }
                    label={
                        draft.editor.indentationGuidesEnabled
                            ? "Visible"
                            : "Hidden"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="active-indentation-guide"
                label="Active indentation guide"
                description="Highlights the indentation guide for the current cursor position."
            >
                <SettingsToggle
                    checked={draft.editor.highlightActiveIndentationGuide}
                    disabled={!draft.editor.indentationGuidesEnabled}
                    onChange={(checked) =>
                        onUpdateEditor(
                            "highlightActiveIndentationGuide",
                            checked,
                        )
                    }
                    label={
                        draft.editor.highlightActiveIndentationGuide
                            ? "Highlighted"
                            : "Not highlighted"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="active-line-highlight"
                label="Active line highlight"
                description="Highlights the row that holds the cursor. Turn it off for a flat code surface."
            >
                <SettingsToggle
                    checked={draft.editor.activeLineHighlightEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("activeLineHighlightEnabled", checked)
                    }
                    label={
                        draft.editor.activeLineHighlightEnabled
                            ? "Highlighted"
                            : "Not highlighted"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="occurrence-outlines"
                label="Occurrence outlines"
                description="Draws a border around every match of the word under the cursor. Turn it off to keep the fill without an outline."
            >
                <SettingsToggle
                    checked={draft.editor.occurrenceHighlightOutlinesEnabled}
                    onChange={(checked) =>
                        onUpdateEditor(
                            "occurrenceHighlightOutlinesEnabled",
                            checked,
                        )
                    }
                    label={
                        draft.editor.occurrenceHighlightOutlinesEnabled
                            ? "Outlined"
                            : "Fill only"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="bracket-pair-guides"
                label="Bracket pair guides"
                description="Shows or removes vertical and horizontal guides connecting matching brackets."
            >
                <SettingsToggle
                    checked={draft.editor.bracketPairGuidesEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("bracketPairGuidesEnabled", checked)
                    }
                    label={
                        draft.editor.bracketPairGuidesEnabled
                            ? "Visible"
                            : "Hidden"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="bracket-pair-rails"
                label="Bracket pair rails"
                description="Draws the horizontal rails that close each bracket guide into a box. Turn it off to keep vertical guides only."
            >
                <SettingsToggle
                    checked={draft.editor.bracketPairHorizontalGuidesEnabled}
                    disabled={!draft.editor.bracketPairGuidesEnabled}
                    onChange={(checked) =>
                        onUpdateEditor(
                            "bracketPairHorizontalGuidesEnabled",
                            checked,
                        )
                    }
                    label={
                        draft.editor.bracketPairHorizontalGuidesEnabled
                            ? "Boxed"
                            : "Vertical only"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="cursor-style"
                label="Cursor style"
                description="Controls the Monaco insertion cursor shape."
            >
                <SearchSelect
                    value={draft.editor.cursorStyle}
                    items={EDITOR_CURSOR_STYLE_ITEMS}
                    onChange={(cursorStyle) =>
                        onUpdateEditor("cursorStyle", cursorStyle)
                    }
                    ariaLabel="Cursor style"
                    placeholder="Search cursor styles..."
                />
            </SettingsField>

            <SettingsField
                rowKey="cursor-blinking"
                label="Cursor blinking"
                description="Controls the cursor animation. Blink, smooth, phase, expand, and solid are all supported; solid disables blinking."
            >
                <SearchSelect
                    value={draft.editor.cursorBlinking}
                    items={EDITOR_CURSOR_BLINKING_ITEMS}
                    onChange={(cursorBlinking) =>
                        onUpdateEditor("cursorBlinking", cursorBlinking)
                    }
                    ariaLabel="Cursor blinking"
                    placeholder="Search cursor blinking..."
                />
            </SettingsField>
        </SettingsSection>
    );
}
