/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type ComponentType,
} from "react";
import { createPortal } from "react-dom";

// Screen pixels kept between the popup and every viewport edge so the last
// option stays clickable when the user right-clicks near the board boundary.
const VIEWPORT_PADDING = 8;

export interface PlanningContextMenuItem {
    label: string;
    icon: ComponentType<{ size?: number | string; className?: string }>;
    destructive?: boolean;
    separatorBefore?: boolean;
    onSelect: () => void;
}

interface Props {
    x: number;
    y: number;
    items: PlanningContextMenuItem[];
    onClose: () => void;
}

const ITEM_CLASSES =
    "flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[12px] text-[var(--axon-editor-foreground)] opacity-75 transition-all duration-150 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100";
const DESTRUCTIVE_ITEM_CLASSES =
    "flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[12px] text-[var(--axon-danger-foreground)] transition-all duration-150 hover:bg-[color-mix(in_srgb,var(--axon-danger-foreground)_14%,transparent)]";
const DIVIDER_CLASSES = "my-1 border-t border-[var(--axon-panel-border)]";

// Floating menu for right-clicking board cards and canvas items. It portals
// to the body because the canvas transform creates a stacking context that
// would otherwise clip a popup near the view edges.
const PlanningContextMenu = ({ x, y, items, onClose }: Props) => {
    const panelRef = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState({ x, y });

    useLayoutEffect(() => {
        const panel = panelRef.current;
        if (!panel) return;
        // Measure after mount because the menu height depends on how many
        // actions the clicked item exposes.
        const rect = panel.getBoundingClientRect();
        setPosition({
            x: Math.min(
                Math.max(x, VIEWPORT_PADDING),
                window.innerWidth - rect.width - VIEWPORT_PADDING,
            ),
            y: Math.min(
                Math.max(y, VIEWPORT_PADDING),
                window.innerHeight - rect.height - VIEWPORT_PADDING,
            ),
        });
    }, [x, y, items.length]);

    useEffect(() => {
        const handleMouseDown = (event: MouseEvent) => {
            if (
                panelRef.current &&
                !panelRef.current.contains(event.target as Node)
            ) {
                onClose();
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            // Window capture runs before the canvas, fullscreen, and drawer Escape
            // handlers so dismissing the menu does not also clear the selection.
            event.stopPropagation();
            onClose();
        };
        document.addEventListener("mousedown", handleMouseDown);
        window.addEventListener("keydown", handleKeyDown, true);
        return () => {
            document.removeEventListener("mousedown", handleMouseDown);
            window.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [onClose]);

    const handleSelect = (item: PlanningContextMenuItem) => {
        item.onSelect();
        onClose();
    };

    return createPortal(
        <div
            ref={panelRef}
            role="menu"
            className="axon-context-menu fixed z-[210] min-w-44 origin-top-left overflow-hidden rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] p-1.5 text-[var(--axon-editor-foreground)] opacity-100 shadow-[0_18px_54px_rgba(0,0,0,0.42)] ring-1 ring-white/[0.03] animate-[axonContextIn_120ms_ease-out]"
            style={{ top: position.y, left: position.x }}
            onPointerDown={(event) => event.stopPropagation()}
            onPointerUp={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
            }}
        >
            {items.map((item) => {
                const Icon = item.icon;
                return (
                    <div key={item.label}>
                        {item.separatorBefore && (
                            <div className={DIVIDER_CLASSES} />
                        )}
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleSelect(item)}
                            className={
                                item.destructive
                                    ? DESTRUCTIVE_ITEM_CLASSES
                                    : ITEM_CLASSES
                            }
                        >
                            <Icon
                                size={13}
                                className={
                                    item.destructive
                                        ? undefined
                                        : "text-[var(--axon-editor-foreground)] opacity-55"
                                }
                            />
                            {item.label}
                        </button>
                    </div>
                );
            })}
        </div>,
        document.body,
    );
};

export default PlanningContextMenu;
