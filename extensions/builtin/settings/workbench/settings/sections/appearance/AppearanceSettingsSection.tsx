/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Download } from "lucide-react";
import { type AxonSettings } from "@axon-editor/shared/core/settings";
import { type ResolvedExtensionIconTheme } from "@axon-editor/shared/extensions/extensions";
import SearchSelect, {
    type SearchSelectItem,
} from "@axon-editor/base/components/SearchSelect";
import {
    EDITOR_SETTINGS_SURFACE_ITEMS,
    EDITOR_SIDEBAR_SIDE_ITEMS,
    ZEN_WORKSPACE_TREE_SURFACE_ITEMS,
} from "../../lib/data/settingsData";
import SettingsField from "../../controls/layout/SettingsField";
import SettingsSection from "../../controls/layout/SettingsSection";
import IconThemePreview from "./iconPreview/IconThemePreview";

export default function AppearanceSettingsSection({
    draft,
    themeItems,
    iconThemeItems,
    iconTheme,
    uiFontItems,
    onOpenExtensions,
    onUpdateEditor,
}: {
    draft: AxonSettings;
    themeItems: SearchSelectItem<string>[];
    iconThemeItems: SearchSelectItem<string>[];
    iconTheme: ResolvedExtensionIconTheme | null;
    uiFontItems: SearchSelectItem<string>[];
    onOpenExtensions: () => void;
    onUpdateEditor: <K extends keyof AxonSettings["editor"]>(
        key: K,
        value: AxonSettings["editor"][K],
    ) => void;
}) {
    return (
        <SettingsSection>
            <SettingsField
                rowKey="theme"
                label="Theme"
                description="Applies to editor chrome, panels, terminal, and Monaco."
            >
                <SearchSelect
                    value={draft.editor.themeId}
                    items={themeItems}
                    onChange={(themeId) => onUpdateEditor("themeId", themeId)}
                    ariaLabel="Theme"
                    placeholder="Search themes..."
                />
            </SettingsField>

            <SettingsField
                rowKey="file-icons"
                label="File icons"
                description="Changes folder and file icons in the sidebar, workspace tree, search results, and previews."
            >
                <div className="space-y-2">
                    <div className="flex items-center gap-2">
                        <div className="min-w-0 flex-1">
                            <SearchSelect
                                value={draft.editor.iconThemeId}
                                items={iconThemeItems}
                                onChange={(iconThemeId) =>
                                    onUpdateEditor("iconThemeId", iconThemeId)
                                }
                                ariaLabel="File icons"
                                placeholder="Search icon themes..."
                            />
                        </div>
                        <button
                            type="button"
                            onClick={onOpenExtensions}
                            className="flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] px-2.5 text-[12px] text-[var(--axon-editor-foreground)] transition-colors hover:bg-[var(--axon-panel-overlay-hover)]"
                        >
                            <Download size={13} />
                            Get icon themes
                        </button>
                    </div>
                    <IconThemePreview iconTheme={iconTheme} />
                </div>
            </SettingsField>

            <SettingsField
                rowKey="ui-font"
                label="UI font"
                description="Controls Axon interface text outside the editor buffer."
            >
                <SearchSelect
                    value={draft.editor.uiFontFamily}
                    items={uiFontItems}
                    onChange={(fontFamily) =>
                        onUpdateEditor("uiFontFamily", fontFamily)
                    }
                    ariaLabel="UI font"
                    placeholder="Search UI fonts..."
                />
            </SettingsField>

            <SettingsField
                rowKey="settings-surface"
                label="Open settings in"
                description="Choose the tab inside the editor or a dedicated settings window that all editor windows reuse."
            >
                <SearchSelect
                    value={draft.editor.openSettingsIn}
                    items={EDITOR_SETTINGS_SURFACE_ITEMS}
                    onChange={(surface) =>
                        onUpdateEditor("openSettingsIn", surface)
                    }
                    ariaLabel="Settings surface"
                    placeholder="Search surfaces..."
                />
            </SettingsField>

            <SettingsField
                rowKey="sidebar-side"
                label="Sidebar side"
                description="Moves the Files, History, and Spotify sidebar to the left or right of the editor."
            >
                <SearchSelect
                    value={draft.editor.sidebarSide}
                    items={EDITOR_SIDEBAR_SIDE_ITEMS}
                    onChange={(side) => onUpdateEditor("sidebarSide", side)}
                    ariaLabel="Main sidebar side"
                    placeholder="Search sides..."
                />
            </SettingsField>

            <SettingsField
                rowKey="zen-workspace-tree-surface"
                label="Zen workspace tree"
                description="Choose whether Cmd/Ctrl+B opens the focused tree overlay or the full sidebar while Zen mode is active."
            >
                <SearchSelect
                    value={draft.editor.zenWorkspaceTreeSurface}
                    items={ZEN_WORKSPACE_TREE_SURFACE_ITEMS}
                    onChange={(surface) =>
                        onUpdateEditor("zenWorkspaceTreeSurface", surface)
                    }
                    ariaLabel="Zen workspace tree surface"
                    placeholder="Search surfaces..."
                />
            </SettingsField>
        </SettingsSection>
    );
}
