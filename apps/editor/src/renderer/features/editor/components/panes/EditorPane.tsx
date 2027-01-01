/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Manages the multi-pane editor layout and drag targets for tabs.
// The split tree decides nested horizontal and vertical geometry while
// PaneTree owns divider sizes and commits them back into the layout on release.
// Tab drags stay in memory here until drop so a cancelled drag never mutates
// workspace state or collapses a source pane.
import { useRef, useState } from "react";
import {
    closestCenter,
    DndContext,
    DragOverlay,
    PointerSensor,
    useSensor,
    useSensors,
    type DragCancelEvent,
    type DragEndEvent,
    type DragMoveEvent,
    type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import {
    type AxonSettings,
    type EditorSettings,
    type ThemeId,
} from "@axon-editor/shared/core/settings";
import { type GitChange } from "@axon-editor/shared/workspace/git";
import { type VimMode } from "@axon-editor/shared/editor/vim/vimMode";
import { type EditorDiagnostic } from "@axon-editor/shared/editor/language/diagnostics/diagnostics";
import {
    type ExtensionState,
    type ExtensionThemeSyntaxStyle,
} from "@axon-editor/shared/extensions/extensions";
import { type Layout, type SplitDirection } from "../../lib/layout/types";
import { type ResolvedThemeTokens } from "@axon-editor/renderer/shared/lib/theme/themeTokens";
import { type EditorNavigationTarget } from "../../lib/layout/navigation/navigation";
import PaneInstance from "./PaneInstance";
import { type WelcomeThemeItem } from "@axon-editor/renderer/features/onboarding/WelcomeTab";
import PaneTree from "./tree/PaneTree";
import { findPaneDropTarget, type PaneDropTarget } from "./drop/paneDropTarget";
import { type DragTabData, type PaneDropData } from "../tabs/TabBar";
import {
    getTree,
    type FileNode,
} from "@axon-editor/renderer/shared/lib/backend/api";
import { addRecentFolder } from "@axon-editor/renderer/features/sidebar";
import { getTabDisplayName } from "../../lib/layout/navigation/tabIdentity";

interface Props {
    layout: Layout;
    language: string;
    availableFonts: AxonSettings["customFonts"];
    extensionState: ExtensionState | null;
    settings: AxonSettings;
    folderPath: string | null;
    onActivatePane: (paneId: string) => void;
    onSelectFile: (paneId: string, filePath: string) => void;
    onCloseTab: (paneId: string, filePath: string) => void;
    onPinTab: (paneId: string, filePath: string, pinned: boolean) => void;
    onOpenAgent: () => void;
    onOpenTabInTerminal?: (filePath: string) => void;
    onOpenFile?: (filePath: string) => void;
    onRevealInSidebar?: (path: string) => void;
    onOpenSettings: () => void;
    onOpenTerminal: () => void;
    onSelectTheme: (themeId: ThemeId) => void;
    onPreviewSettings: (settings: AxonSettings) => void;
    onSaveSettings: (
        settings: AxonSettings,
    ) => boolean | void | Promise<boolean | void>;
    onOpenExtensions: () => void;
    onOpenLanguageTools: () => void;
    onViewLogs: () => void;
    themeItems: WelcomeThemeItem[];
    onOpenNavigationTarget?: (
        target: Omit<EditorNavigationTarget, "id">,
    ) => void;
    onReorderTabs: (paneId: string, newTabs: string[]) => void;
    onDirtyChange: (paneId: string, filePath: string, dirty: boolean) => void;
    onCursorChange: (line: number, col: number) => void;
    onLanguageChange: (lang: string) => void;
    onVimModeChange?: (filePath: string, mode: VimMode) => void;
    onMoveTabBetweenPanes: (
        filePath: string,
        sourcePaneId: string,
        targetPaneId: string,
    ) => void;
    onClosePane: (paneId: string) => void;
    onResizeSplit: (splitId: string, sizes: number[]) => void;
    onMoveTabToSplit: (
        filePath: string,
        sourcePaneId: string,
        targetPaneId: string,
        direction: SplitDirection,
    ) => void;
    onSplitFileAtPane: (
        paneId: string,
        direction: SplitDirection,
        filePath: string,
    ) => void;
    onMoveTabToNextPane: (paneId: string, filePath: string) => void;
    onTogglePaneMaximize: (paneId: string) => void;
    editorSettings: EditorSettings;
    languageServicesEnabled: boolean;
    currentThemeId: ThemeId;
    themeSyntax: Record<string, ExtensionThemeSyntaxStyle>;
    themeTokens: ResolvedThemeTokens;
    navigationTarget: EditorNavigationTarget | null;
    gitChanges?: GitChange[];
    isGitRepository?: boolean;
    diagnostics: EditorDiagnostic[];
    deletedFiles?: Set<string>;
    handleOpenFolder: () => void;
    handleNewFile: () => void;
    handleFolderChange: (path: string, fileTree: FileNode) => void;
    nativeControlInset?: {
        start: number;
        end: number;
    };
}

function isDragTabData(data: unknown): data is DragTabData {
    return (
        typeof data === "object" &&
        data !== null &&
        (data as DragTabData).type === "tab" &&
        typeof (data as DragTabData).paneId === "string" &&
        typeof (data as DragTabData).filePath === "string"
    );
}

function isPaneDropData(data: unknown): data is PaneDropData {
    return (
        typeof data === "object" &&
        data !== null &&
        (data as PaneDropData).type === "pane" &&
        typeof (data as PaneDropData).paneId === "string"
    );
}

function GhostTab({ path }: { path: string }) {
    const name = getTabDisplayName(path);
    return (
        <div className="flex h-9 shrink-0 select-none items-center gap-1.5 border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] px-3 text-[12px] text-[var(--axon-editor-foreground)] opacity-95 shadow-lg">
            <span>{name}</span>
        </div>
    );
}

// dnd-kit reports movement relative to the pointer-down event. Reconstructing
// the current pointer position gives us a single source of truth shared with
// native file drags, instead of relying on whichever droppable happened to win
// collision detection under the ghost tab.
const getDragPointer = (event: {
    activatorEvent: Event;
    delta: { x: number; y: number };
}) => {
    const activator = event.activatorEvent;
    if (activator instanceof MouseEvent) {
        return {
            x: activator.clientX + event.delta.x,
            y: activator.clientY + event.delta.y,
        };
    }
    if (activator instanceof TouchEvent && activator.touches[0]) {
        return {
            x: activator.touches[0].clientX + event.delta.x,
            y: activator.touches[0].clientY + event.delta.y,
        };
    }
    return null;
};

export default function EditorPane({
    layout,
    language,
    availableFonts,
    extensionState,
    settings,
    folderPath,
    onActivatePane,
    onSelectFile,
    onCloseTab,
    onPinTab,
    onOpenAgent,
    onOpenTabInTerminal,
    onOpenFile,
    onRevealInSidebar,
    onOpenSettings,
    onOpenTerminal,
    onSelectTheme,
    onPreviewSettings,
    onSaveSettings,
    onOpenExtensions,
    onOpenLanguageTools,
    onViewLogs,
    themeItems,
    onOpenNavigationTarget,
    onReorderTabs,
    onDirtyChange,
    onCursorChange,
    onLanguageChange,
    onVimModeChange,
    onMoveTabBetweenPanes,
    onClosePane,
    onResizeSplit,
    onMoveTabToSplit,
    onSplitFileAtPane,
    onMoveTabToNextPane,
    onTogglePaneMaximize,
    editorSettings,
    languageServicesEnabled,
    currentThemeId,
    themeSyntax,
    themeTokens,
    navigationTarget,
    gitChanges,
    isGitRepository,
    diagnostics,
    deletedFiles,
    handleOpenFolder,
    handleNewFile,
    handleFolderChange,
    nativeControlInset,
}: Props) {
    const [draggingTab, setDraggingTab] = useState<DragTabData | null>(null);
    const [dragPreview, setDragPreview] = useState<PaneDropTarget | null>(null);
    const paneElementsRef = useRef(new Map<string, HTMLDivElement>());

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: { distance: 6 },
        }),
    );

    // Only tab drags are mirrored into the overlay. Keeping the source data here
    // lets the drag ghost render even after the original sortable tab is hidden.
    const handleDragStart = (event: DragStartEvent) => {
        const data = event.active.data.current;
        if (isDragTabData(data)) setDraggingTab(data);
    };

    // Move updates drive only the split preview. Layout mutations wait for drop
    // so panes do not jump around while the user is still deciding where to go.
    const handleDragMove = (event: DragMoveEvent) => {
        const activeData = event.active.data.current;
        const pointer = getDragPointer(event);
        if (!isDragTabData(activeData) || !pointer) {
            setDragPreview((current) => (current === null ? current : null));
            return;
        }
        const target = findPaneDropTarget(
            paneElementsRef.current,
            pointer.x,
            pointer.y,
        );
        const nextPreview = target?.direction ? target : null;
        // Drag moves fire on every pointer sample. Updating only when the split
        // target changes keeps pane previews from re-rendering during ordinary tab
        // reordering inside the tab strip.
        setDragPreview((current) =>
            current?.paneId === nextPreview?.paneId &&
            current?.direction === nextPreview?.direction
                ? current
                : nextPreview,
        );
    };

    const handleDragCancel = (_event: DragCancelEvent) => {
        // Escape or a lost pointer must leave both the ghost and split preview
        // cleared; the layout itself was never touched during the drag.
        setDraggingTab(null);
        setDragPreview(null);
    };

    // Pointer geometry wins over dnd-kit's `over` target because the nearest
    // droppable can be a tab or pane center even while the pointer is sitting over
    // a pane edge. Only same-pane reordering falls back to sortable metadata.
    const handleDragEnd = (event: DragEndEvent) => {
        const activeData = event.active.data.current;
        const overData = event.over?.data.current;
        setDraggingTab(null);
        setDragPreview(null);

        if (!isDragTabData(activeData)) return;

        const pointer = getDragPointer(event);
        const pointerTarget = pointer
            ? findPaneDropTarget(paneElementsRef.current, pointer.x, pointer.y)
            : null;
        if (pointerTarget?.direction) {
            onMoveTabToSplit(
                activeData.filePath,
                activeData.paneId,
                pointerTarget.paneId,
                pointerTarget.direction,
            );
            return;
        }
        if (pointerTarget && pointerTarget.paneId !== activeData.paneId) {
            onMoveTabBetweenPanes(
                activeData.filePath,
                activeData.paneId,
                pointerTarget.paneId,
            );
            return;
        }

        if (!overData) return;

        const targetPaneId = isDragTabData(overData)
            ? overData.paneId
            : isPaneDropData(overData)
              ? overData.paneId
              : null;

        if (!targetPaneId) return;

        if (targetPaneId !== activeData.paneId) {
            onMoveTabBetweenPanes(
                activeData.filePath,
                activeData.paneId,
                targetPaneId,
            );
            return;
        }

        if (!isDragTabData(overData)) return;

        const pane = layout.panes.find((p) => p.id === activeData.paneId);
        if (!pane || activeData.filePath === overData.filePath) return;

        const oldIndex = pane.openTabs.indexOf(activeData.filePath);
        const newIndex = pane.openTabs.indexOf(overData.filePath);
        if (oldIndex === -1 || newIndex === -1) return;

        onReorderTabs(
            activeData.paneId,
            arrayMove(pane.openTabs, oldIndex, newIndex),
        );
    };

    // A stale maximized id from a damaged save must not blank the editor area.
    // Falling back to the normal tree keeps every restored pane reachable.
    const maximizedPaneId =
        layout.maximizedPaneId &&
        layout.panes.some((pane) => pane.id === layout.maximizedPaneId)
            ? layout.maximizedPaneId
            : null;

    // Pane refs are measured for edge drops and only exist for rendered panes.
    // When one pane is maximized the others unmount on purpose, so their saved
    // view state is what preserves their scroll and cursor position on restore.
    const renderPane = (paneId: string) => {
        const pane = layout.panes.find((candidate) => candidate.id === paneId);
        if (!pane) return null;

        const paneIndex = layout.panes.findIndex(
            (candidate) => candidate.id === paneId,
        );
        const receivesNativeInset = maximizedPaneId
            ? paneId === maximizedPaneId
            : paneIndex === 0;
        const showActiveBorder =
            layout.panes.length > 1 &&
            !maximizedPaneId &&
            pane.id === layout.activePaneId;

        return (
            <div
                key={pane.id}
                ref={(element) => {
                    if (element) paneElementsRef.current.set(pane.id, element);
                    else paneElementsRef.current.delete(pane.id);
                }}
                data-axon-pane-id={pane.id}
                className="flex min-h-0 min-w-0 flex-1 overflow-hidden"
            >
                <PaneInstance
                    pane={pane}
                    language={language}
                    availableFonts={availableFonts}
                    extensionState={extensionState}
                    settings={settings}
                    folderPath={folderPath}
                    isActive={pane.id === layout.activePaneId}
                    showActiveBorder={showActiveBorder}
                    dropPreviewDirection={
                        dragPreview?.paneId === pane.id
                            ? dragPreview.direction
                            : null
                    }
                    isMaximized={maximizedPaneId === pane.id}
                    hasMultiplePanes={layout.panes.length > 1}
                    onActivate={() => onActivatePane(pane.id)}
                    onSelectFile={(f) => onSelectFile(pane.id, f)}
                    onCloseTab={(f) => onCloseTab(pane.id, f)}
                    onPinTab={(f, pinned) => onPinTab(pane.id, f, pinned)}
                    onCloseEmptyPane={
                        layout.panes.length > 1
                            ? () => onClosePane(pane.id)
                            : undefined
                    }
                    onTogglePaneMaximize={() => onTogglePaneMaximize(pane.id)}
                    onSplitTab={(direction, filePath) =>
                        onSplitFileAtPane(pane.id, direction, filePath)
                    }
                    onMoveTabToNextPane={(filePath) =>
                        onMoveTabToNextPane(pane.id, filePath)
                    }
                    onSplitFileAtPane={(direction, filePath) =>
                        onSplitFileAtPane(pane.id, direction, filePath)
                    }
                    onOpenTabInTerminal={onOpenTabInTerminal}
                    onOpenFile={onOpenFile}
                    onRevealInSidebar={onRevealInSidebar}
                    onOpenAgent={onOpenAgent}
                    onOpenSettings={onOpenSettings}
                    onOpenTerminal={onOpenTerminal}
                    onSelectTheme={onSelectTheme}
                    onPreviewSettings={onPreviewSettings}
                    onSaveSettings={onSaveSettings}
                    onOpenExtensions={onOpenExtensions}
                    onOpenLanguageTools={onOpenLanguageTools}
                    onViewLogs={onViewLogs}
                    themeItems={themeItems}
                    onOpenNavigationTarget={onOpenNavigationTarget}
                    onDirtyChange={(f, d) => onDirtyChange(pane.id, f, d)}
                    onCursorChange={onCursorChange}
                    onLanguageChange={onLanguageChange}
                    onVimModeChange={onVimModeChange}
                    editorSettings={editorSettings}
                    languageServicesEnabled={languageServicesEnabled}
                    currentThemeId={currentThemeId}
                    themeSyntax={themeSyntax}
                    themeTokens={themeTokens}
                    navigationTarget={navigationTarget}
                    gitChanges={gitChanges}
                    isGitRepository={isGitRepository}
                    diagnostics={diagnostics}
                    deletedFiles={deletedFiles}
                    onOpenFolder={handleOpenFolder}
                    onNewFile={handleNewFile}
                    onSelectRecentFolder={async (path) => {
                        const fileTree = await getTree(path);
                        addRecentFolder(path);
                        handleFolderChange(path, fileTree);
                    }}
                    nativeControlInset={
                        receivesNativeInset ? nativeControlInset : undefined
                    }
                />
            </div>
        );
    };

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragMove={handleDragMove}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
        >
            <div className="flex flex-1 overflow-hidden">
                {maximizedPaneId ? (
                    renderPane(maximizedPaneId)
                ) : (
                    <PaneTree
                        node={layout.root}
                        renderPane={renderPane}
                        onResizeSplit={onResizeSplit}
                    />
                )}
            </div>
            <DragOverlay>
                {draggingTab && <GhostTab path={draggingTab.filePath} />}
            </DragOverlay>
        </DndContext>
    );
}
