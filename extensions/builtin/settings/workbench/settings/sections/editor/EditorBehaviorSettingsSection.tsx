/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type AxonSettings } from "@axon-editor/shared/core/settings";
import SearchSelect from "@axon-editor/base/components/SearchSelect";
import {
    EDITOR_HOVER_PLACEMENT_ITEMS,
    MULTI_CURSOR_MODIFIER_ITEMS,
} from "../../lib/data/settingsData";
import SettingsField from "../../controls/layout/SettingsField";
import SettingsSection from "../../controls/layout/SettingsSection";
import SettingsToggle from "../../controls/inputs/SettingsToggle";

export default function EditorBehaviorSettingsSection({
    draft,
    onUpdateEditor,
}: {
    draft: AxonSettings;
    onUpdateEditor: <K extends keyof AxonSettings["editor"]>(
        key: K,
        value: AxonSettings["editor"][K],
    ) => void;
}) {
    return (
        <SettingsSection
            title="Editor behavior"
            description="Control the editor behaviors that affect daily writing, navigation, and reading. Changes apply immediately so you can feel the difference without restarting Axon."
            compact
            divider
        >
            <SettingsField
                rowKey="auto-save"
                label="Auto Save"
                description="Writes dirty files after one second without requiring Command/Ctrl+S. The same toggle is available in the operating-system File menu."
            >
                <SettingsToggle
                    checked={draft.editor.autoSave}
                    onChange={(checked) => onUpdateEditor("autoSave", checked)}
                    label={draft.editor.autoSave ? "Enabled" : "Disabled"}
                />
            </SettingsField>

            <SettingsField
                rowKey="format-on-save"
                label="Format on save"
                description="Runs Prettier for supported files and the active language server formatter for other languages before writing to disk."
            >
                <SettingsToggle
                    checked={draft.editor.formatOnSave}
                    onChange={(checked) =>
                        onUpdateEditor("formatOnSave", checked)
                    }
                    label={draft.editor.formatOnSave ? "Enabled" : "Disabled"}
                />
            </SettingsField>

            <SettingsField
                rowKey="prettier-indentation"
                label="Prettier indentation"
                description="Uses tab width and spaces/tabs from the project's Prettier config when formatting supported files. Turn off to use the editor Tab size and Indent with spaces settings."
            >
                <SettingsToggle
                    checked={draft.editor.prettierIndentationEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("prettierIndentationEnabled", checked)
                    }
                    label={
                        draft.editor.prettierIndentationEnabled
                            ? "Enabled"
                            : "Disabled"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="snippets"
                label="Snippets"
                description="Shows Axon and language-server snippets in the completion popup."
            >
                <SettingsToggle
                    checked={draft.editor.snippetsEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("snippetsEnabled", checked)
                    }
                    label={
                        draft.editor.snippetsEnabled ? "Enabled" : "Disabled"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="emmet"
                label="Emmet"
                description="Expands common HTML and JSX abbreviations such as .card, button.primary, and section.hero."
            >
                <SettingsToggle
                    checked={draft.editor.emmetEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("emmetEnabled", checked)
                    }
                    label={draft.editor.emmetEnabled ? "Enabled" : "Disabled"}
                />
            </SettingsField>

            <SettingsField
                rowKey="vim-keybindings"
                label="Vim keybindings"
                description="Enables Vim-style Normal, Insert, and Visual keybindings in file editors. Toggle the same setting from the command palette or with Cmd+Alt+V / Ctrl+Alt+V."
            >
                <SettingsToggle
                    checked={draft.editor.vimModeEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("vimModeEnabled", checked)
                    }
                    label={draft.editor.vimModeEnabled ? "Enabled" : "Disabled"}
                />
            </SettingsField>

            <SettingsField
                rowKey="multi-cursor-modifier"
                label="Multi-cursor modifier"
                description="Choose the modifier used for adding cursors with mouse clicks."
            >
                <SearchSelect
                    value={draft.editor.multiCursorModifier}
                    items={MULTI_CURSOR_MODIFIER_ITEMS}
                    onChange={(modifier) =>
                        onUpdateEditor("multiCursorModifier", modifier)
                    }
                    ariaLabel="Multi-cursor modifier"
                    placeholder="Select modifier..."
                />
            </SettingsField>

            <SettingsField
                rowKey="breadcrumbs"
                label="Breadcrumbs"
                description="Shows the current file path and nearest symbol above the editor."
            >
                <SettingsToggle
                    checked={draft.editor.breadcrumbsEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("breadcrumbsEnabled", checked)
                    }
                    label={
                        draft.editor.breadcrumbsEnabled ? "Enabled" : "Disabled"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="hover-placement"
                label="Hover placement"
                description="Choose whether editor hover details prefer to open above or below the current line. Monaco can use the opposite side when space is limited."
            >
                <SearchSelect
                    value={draft.editor.hoverPlacement}
                    items={EDITOR_HOVER_PLACEMENT_ITEMS}
                    onChange={(placement) =>
                        onUpdateEditor("hoverPlacement", placement)
                    }
                    ariaLabel="Editor hover placement"
                    placeholder="Select placement..."
                />
            </SettingsField>

            <SettingsField
                rowKey="sticky-scroll"
                label="Sticky scroll"
                description="Keeps the current scope visible at the top while scrolling through long files."
            >
                <SettingsToggle
                    checked={draft.editor.stickyScrollEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("stickyScrollEnabled", checked)
                    }
                    label={
                        draft.editor.stickyScrollEnabled
                            ? "Enabled"
                            : "Disabled"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="line-trace"
                label="Line Trace"
                description="Shows the author, commit age, and summary for the committed line under the cursor."
            >
                <SettingsToggle
                    checked={draft.editor.lineTraceEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("lineTraceEnabled", checked)
                    }
                    label={draft.editor.lineTraceEnabled ? "Visible" : "Hidden"}
                />
            </SettingsField>

            <SettingsField
                rowKey="remember-expanded-folders"
                label="Remember expanded folders"
                description="Keeps nested folders expanded in the file explorer when you collapse and reopen a parent folder. Disable to reset the whole subtree whenever a folder is collapsed."
            >
                <SettingsToggle
                    checked={draft.editor.rememberExpandedFolders}
                    onChange={(checked) =>
                        onUpdateEditor("rememberExpandedFolders", checked)
                    }
                    label={
                        draft.editor.rememberExpandedFolders
                            ? "Enabled"
                            : "Disabled"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="git-graph-status"
                label="Git Graph status-bar control"
                description="Shows the Git Graph button in the status bar when a workspace is open."
            >
                <SettingsToggle
                    checked={draft.editor.showGitGraph}
                    onChange={(checked) =>
                        onUpdateEditor("showGitGraph", checked)
                    }
                    label={draft.editor.showGitGraph ? "Visible" : "Hidden"}
                />
            </SettingsField>

            <SettingsField
                rowKey="workspace-stats"
                label="Workspace file and folder counts"
                description="Shows animated workspace file and folder totals in the status bar, including workspaces without a Git repository."
            >
                <SettingsToggle
                    checked={draft.editor.showWorkspaceStats}
                    onChange={(checked) =>
                        onUpdateEditor("showWorkspaceStats", checked)
                    }
                    label={
                        draft.editor.showWorkspaceStats ? "Visible" : "Hidden"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="code-folding"
                label="Code folding"
                description="Enables fold controls and folding keyboard commands."
            >
                <SettingsToggle
                    checked={draft.editor.codeFoldingEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("codeFoldingEnabled", checked)
                    }
                    label={
                        draft.editor.codeFoldingEnabled ? "Enabled" : "Disabled"
                    }
                />
            </SettingsField>

            <SettingsField
                rowKey="minimap"
                label="Minimap"
                description="Shows a compact file map on the right side of the editor."
            >
                <SettingsToggle
                    checked={draft.editor.minimapEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("minimapEnabled", checked)
                    }
                    label={draft.editor.minimapEnabled ? "Enabled" : "Disabled"}
                />
            </SettingsField>

            <SettingsField
                rowKey="editor-scrollbar"
                label="Editor scrollbar"
                description="Shows the editor scrollbars and their overview ruler markers."
            >
                <SettingsToggle
                    checked={draft.editor.editorScrollbarEnabled}
                    onChange={(checked) =>
                        onUpdateEditor("editorScrollbarEnabled", checked)
                    }
                    label={
                        draft.editor.editorScrollbarEnabled
                            ? "Enabled"
                            : "Disabled"
                    }
                />
            </SettingsField>
        </SettingsSection>
    );
}
