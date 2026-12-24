/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Renders all open file tabs with drag to reorder and inter-pane drag support.
// Uses dnd-kit metadata instead of raw file-path IDs so the same file can be
// open in multiple panes without confusing the drag target.
// Active tab highlighted, dirty tabs show cyan dot that reveals close on hover.
import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
    SortableContext,
    horizontalListSortingStrategy,
    useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
    ArrowRight,
    Columns2,
    Copy,
    Maximize2,
    Minimize2,
    PanelRightClose,
    Pin,
    PinOff,
    Rows2,
    Terminal as TerminalIcon,
    X,
} from "lucide-react";
import ChromeTab from "./ChromeTab";
import {
    getTabDisplayName,
    getTabFilePath,
    getTabTooltipLabel,
    isVirtualTabPath,
} from "../../lib/layout/navigation/tabIdentity";
import { type SplitDirection } from "../../lib/layout/types";

export interface DragTabData {
    type: "tab";
    paneId: string;
    filePath: string;
}

export interface PaneDropData {
    type: "pane";
    paneId: string;
}

export function getTabDragId(paneId: string, filePath: string): string {
    return `tab:${paneId}:${filePath}`;
}

export function getPaneDropId(paneId: string): string {
    return `pane:${paneId}`;
}

interface Props {
    openTabs: string[];
    activeFile: string | null;
    dirtyFiles: Record<string, boolean>;
    deletedFiles?: Set<string>;
    pinnedTabs?: string[];
    onSelect: (path: string) => void;
    onClose: (path: string) => void;
    onPinTab: (path: string, pinned: boolean) => void;
    onOpenInTerminal?: (path: string) => void;
    paneId: string;
    nativeControlInset?: {
        start: number;
        end: number;
    };
    isMaximized?: boolean;
    hasMultiplePanes?: boolean;
    onTogglePaneMaximize?: () => void;
    onSplitTab?: (direction: SplitDirection, filePath: string) => void;
    onMoveTabToNextPane?: (filePath: string) => void;
    onClosePane?: () => void;
}

interface ContextMenuState {
    path: string;
    x: number;
    y: number;
}

function SortableTab({
    path,
    paneId,
    isActive,
    isDirty,
    isDeleted,
    isPinned,
    onSelect,
    onClose,
    onContextMenu,
}: {
    path: string;
    paneId: string;
    isActive: boolean;
    isDirty: boolean;
    isDeleted: boolean;
    isPinned: boolean;
    onSelect: (path: string) => void;
    onClose: (path: string) => void;
    onContextMenu: (path: string, rect: DOMRect) => void;
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({
        id: getTabDragId(paneId, path),
        data: {
            type: "tab",
            paneId,
            filePath: path,
        } satisfies DragTabData,
    });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 50 : undefined,
        opacity: isDragging ? 0 : 1,
        WebkitAppRegion: "no-drag",
    } as CSSProperties;

    const name = getTabDisplayName(path);
    return (
        <ChromeTab
            ref={setNodeRef}
            style={style}
            {...attributes}
            {...listeners}
            label={name}
            active={isActive}
            dirty={isDirty}
            deleted={isDeleted}
            pinned={isPinned}
            tooltipLabel={getTabTooltipLabel(path)}
            tooltipDelayMs={3000}
            closeLabel={`Close ${name}`}
            onClick={() => onSelect(path)}
            onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onContextMenu(
                    path,
                    event.currentTarget.getBoundingClientRect(),
                );
            }}
            onAuxClick={(e) => {
                if (e.button === 1) onClose(path);
            }}
            onClose={(event) => {
                event.stopPropagation();
                onClose(path);
            }}
        />
    );
}

// Tab actions live in a portal so the menu is not clipped by a narrow split
// pane or the horizontal tab scroller. Split and move actions are optional so
// terminal tabs can reuse the same shell without exposing editor pane controls.
function ContextMenu({
    menu,
    openTabs,
    onClose,
    onCloseMenu,
    pinnedTabs,
    onPinTab,
    onOpenInTerminal,
    isMaximized,
    hasMultiplePanes,
    onTogglePaneMaximize,
    onSplitTab,
    onMoveTabToNextPane,
    onClosePane,
}: {
    menu: ContextMenuState;
    openTabs: string[];
    onClose: (path: string) => void;
    onCloseMenu: () => void;
    pinnedTabs: string[];
    onPinTab: (path: string, pinned: boolean) => void;
    onOpenInTerminal?: (path: string) => void;
    isMaximized?: boolean;
    hasMultiplePanes?: boolean;
    onTogglePaneMaximize?: () => void;
    onSplitTab?: (direction: SplitDirection, filePath: string) => void;
    onMoveTabToNextPane?: (filePath: string) => void;
    onClosePane?: () => void;
}) {
    const tabIndex = openTabs.indexOf(menu.path);
    const canCloseRight = tabIndex >= 0 && tabIndex < openTabs.length - 1;
    const canCloseOthers = openTabs.length > 1;
    const isPinned = pinnedTabs.includes(menu.path);
    const realPath = getTabFilePath(menu.path);
    const isVirtualTab = isVirtualTabPath(menu.path);

    const runAction = (action: () => void) => {
        action();
        onCloseMenu();
    };

    const menuItemClass =
        "flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-[12px] text-[var(--axon-editor-foreground)] transition-colors hover:bg-[var(--axon-panel-overlay-hover)] disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent";

    return createPortal(
        <div
            className="axon-popup-surface fixed z-[200] min-w-48 overflow-hidden rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] py-1 text-[var(--axon-editor-foreground)] shadow-[0_18px_48px_rgba(0,0,0,0.38)] ring-1 ring-white/[0.03]"
            style={{
                left: `min(${menu.x}px, calc(100vw - 13rem))`,
                top: `min(${menu.y}px, calc(100vh - 17rem))`,
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
        >
            <button
                type="button"
                className={menuItemClass}
                onClick={() => runAction(() => onClose(menu.path))}
            >
                <X size={13} />
                <span>Close</span>
            </button>
            {onClosePane ? (
                <button
                    type="button"
                    className={menuItemClass}
                    onClick={() => runAction(onClosePane)}
                >
                    <PanelRightClose size={13} />
                    <span>Close pane</span>
                </button>
            ) : null}
            {onSplitTab ? (
                <>
                    <button
                        type="button"
                        className={menuItemClass}
                        onClick={() =>
                            runAction(() => onSplitTab("right", menu.path))
                        }
                    >
                        <Columns2 size={13} />
                        <span>Split right</span>
                    </button>
                    <button
                        type="button"
                        className={menuItemClass}
                        onClick={() =>
                            runAction(() => onSplitTab("down", menu.path))
                        }
                    >
                        <Rows2 size={13} />
                        <span>Split down</span>
                    </button>
                </>
            ) : null}
            {onMoveTabToNextPane && hasMultiplePanes ? (
                <button
                    type="button"
                    className={menuItemClass}
                    onClick={() =>
                        runAction(() => onMoveTabToNextPane(menu.path))
                    }
                >
                    <ArrowRight size={13} />
                    <span>Move to next pane</span>
                </button>
            ) : null}
            {onTogglePaneMaximize && hasMultiplePanes ? (
                <button
                    type="button"
                    className={menuItemClass}
                    onClick={() => runAction(onTogglePaneMaximize)}
                >
                    {isMaximized ? (
                        <Minimize2 size={13} />
                    ) : (
                        <Maximize2 size={13} />
                    )}
                    <span>
                        {isMaximized ? "Restore pane" : "Maximize pane"}
                    </span>
                </button>
            ) : null}
            <button
                type="button"
                className={menuItemClass}
                onClick={() => runAction(() => onPinTab(menu.path, !isPinned))}
            >
                {isPinned ? <PinOff size={13} /> : <Pin size={13} />}
                <span>{isPinned ? "Unpin tab" : "Pin tab"}</span>
            </button>
            <button
                type="button"
                disabled={!canCloseOthers}
                className={menuItemClass}
                onClick={() =>
                    runAction(() =>
                        openTabs
                            .filter((path) => path !== menu.path)
                            .filter((path) => !pinnedTabs.includes(path))
                            .forEach((path) => onClose(path)),
                    )
                }
            >
                <PanelRightClose size={13} />
                <span>Close others</span>
            </button>
            <button
                type="button"
                disabled={!canCloseRight}
                className={menuItemClass}
                onClick={() =>
                    runAction(() =>
                        openTabs
                            .slice(tabIndex + 1)
                            .filter((path) => !pinnedTabs.includes(path))
                            .forEach((path) => onClose(path)),
                    )
                }
            >
                <PanelRightClose size={13} />
                <span>Close tabs to right</span>
            </button>
            {onOpenInTerminal ? (
                <button
                    type="button"
                    disabled={isVirtualTab}
                    className={menuItemClass}
                    onClick={() => runAction(() => onOpenInTerminal(realPath))}
                >
                    <TerminalIcon size={13} />
                    <span>Open in terminal</span>
                </button>
            ) : null}
            <button
                type="button"
                disabled={isVirtualTab}
                className={menuItemClass}
                onClick={() =>
                    runAction(() => {
                        void window.axon.copyText(realPath);
                    })
                }
            >
                <Copy size={13} />
                <span>Copy path</span>
            </button>
        </div>,
        document.body,
    );
}

// In zen the toolbar and sidebar are hidden and the tab strip is the first UI
// under Electron's frameless titlebar, so App.css makes it the window drag
// region for that mode only. In normal mode the toolbar owns the drag region;
// keeping it off the strip here prevents the full-width drag band from
// swallowing clicks on the toolbar popovers and full-height modal headers that
// open over it. macOS owns the left traffic-light area and Windows the right
// caption overlay, so nativeControlInset pads the scroll container to keep tabs
// clickable without shifting editor content in normal mode. Each tab opts out
// of the drag region with -webkit-app-region: no-drag so reordering and clicks
// keep working.
export default function TabBar({
    openTabs,
    activeFile,
    dirtyFiles,
    deletedFiles,
    pinnedTabs = [],
    onSelect,
    onClose,
    onPinTab,
    onOpenInTerminal,
    paneId,
    nativeControlInset = { start: 0, end: 0 },
    isMaximized = false,
    hasMultiplePanes = false,
    onTogglePaneMaximize,
    onSplitTab,
    onMoveTabToNextPane,
    onClosePane,
}: Props) {
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(
        null,
    );

    useEffect(() => {
        if (!contextMenu) return;

        const closeMenu = () => setContextMenu(null);
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") closeMenu();
        };

        window.addEventListener("pointerdown", closeMenu);
        window.addEventListener("keydown", handleKeyDown);
        return () => {
            window.removeEventListener("pointerdown", closeMenu);
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [contextMenu]);

    if (openTabs.length === 0) {
        return (
            <div
                className="axon-tab-strip flex h-9 items-center border-b border-[var(--axon-panel-border)] bg-[var(--axon-toolbar-background)] px-3"
                style={
                    {
                        paddingLeft: nativeControlInset.start
                            ? `calc(0.75rem + ${nativeControlInset.start}px)`
                            : undefined,
                        paddingRight: nativeControlInset.end
                            ? `calc(0.75rem + ${nativeControlInset.end}px)`
                            : undefined,
                    } as CSSProperties
                }
            >
                <span className="text-[11px] text-[var(--axon-editor-foreground)] opacity-35">
                    no file open
                </span>
            </div>
        );
    }

    return (
        <SortableContext
            items={openTabs.map((path) => getTabDragId(paneId, path))}
            strategy={horizontalListSortingStrategy}
        >
            <div
                className="axon-tab-strip flex h-9 items-stretch overflow-x-auto border-b border-[var(--axon-panel-border)] bg-[var(--axon-toolbar-background)]"
                onDoubleClick={(event) => {
                    if (event.target !== event.currentTarget) return;
                    onTogglePaneMaximize?.();
                }}
                style={
                    {
                        paddingLeft: nativeControlInset.start || undefined,
                        paddingRight: nativeControlInset.end || undefined,
                    } as CSSProperties
                }
            >
                {openTabs.map((path) => (
                    <SortableTab
                        key={path}
                        path={path}
                        paneId={paneId}
                        isActive={path === activeFile}
                        isDirty={!!dirtyFiles[path]}
                        isDeleted={deletedFiles?.has(path) ?? false}
                        isPinned={pinnedTabs.includes(path)}
                        onSelect={onSelect}
                        onClose={onClose}
                        onContextMenu={(filePath, rect) =>
                            setContextMenu({
                                path: filePath,
                                x: rect.left,
                                y: rect.bottom + 4,
                            })
                        }
                    />
                ))}
                {contextMenu ? (
                    <ContextMenu
                        menu={contextMenu}
                        openTabs={openTabs}
                        onClose={onClose}
                        onCloseMenu={() => setContextMenu(null)}
                        pinnedTabs={pinnedTabs}
                        onPinTab={onPinTab}
                        onOpenInTerminal={onOpenInTerminal}
                        isMaximized={isMaximized}
                        hasMultiplePanes={hasMultiplePanes}
                        onTogglePaneMaximize={onTogglePaneMaximize}
                        onSplitTab={onSplitTab}
                        onMoveTabToNextPane={onMoveTabToNextPane}
                        onClosePane={onClosePane}
                    />
                ) : null}
            </div>
        </SortableContext>
    );
}
