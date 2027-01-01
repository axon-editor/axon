/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Columns2, FileText, FolderOpen, Rows2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface FileContextMenuProps {
    menu: { x: number; y: number; path: string };
    onClose: () => void;
    onOpen: (path: string) => void;
    onSplitRight: (path: string) => void;
    onSplitDown: (path: string) => void;
    onRevealInSidebar: (path: string) => void;
}

const MENU_PADDING = 8;

const itemClassName =
    "flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[12px] text-[var(--axon-editor-foreground)] opacity-75 transition-all duration-150 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100";

const iconClassName =
    "text-[var(--axon-editor-foreground)] opacity-55";

export const FileContextMenu = ({
    menu,
    onClose,
    onOpen,
    onSplitRight,
    onSplitDown,
    onRevealInSidebar,
}: FileContextMenuProps) => {
    const ref = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState({ x: menu.x, y: menu.y });

    useEffect(() => {
        const handleMouseDown = (event: MouseEvent) => {
            if (ref.current && !ref.current.contains(event.target as Node)) {
                onClose();
            }
        };
        document.addEventListener("mousedown", handleMouseDown);
        return () => document.removeEventListener("mousedown", handleMouseDown);
    }, [onClose]);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        document.addEventListener("keydown", handleKeyDown, true);
        return () => document.removeEventListener("keydown", handleKeyDown, true);
    }, [onClose]);

    useLayoutEffect(() => {
        const panel = ref.current;
        if (!panel) return;
        const rect = panel.getBoundingClientRect();
        setPosition({
            x: Math.min(
                Math.max(menu.x, MENU_PADDING),
                window.innerWidth - rect.width - MENU_PADDING,
            ),
            y: Math.min(
                Math.max(menu.y, MENU_PADDING),
                window.innerHeight - rect.height - MENU_PADDING,
            ),
        });
    }, [menu.x, menu.y]);

    const runAction = (action: (path: string) => void) => {
        action(menu.path);
        onClose();
    };

    return createPortal(
        <div
            ref={ref}
            className="axon-context-menu fixed z-[200] min-w-48 origin-top-left overflow-hidden rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] p-1.5 text-[var(--axon-editor-foreground)] opacity-100 shadow-[0_18px_54px_rgba(0,0,0,0.42)] ring-1 ring-white/[0.03] animate-[axonContextIn_120ms_ease-out]"
            style={{ top: position.y, left: position.x }}
            onContextMenu={(event) => event.preventDefault()}
        >
            <div className="space-y-0.5">
                <button
                    type="button"
                    onClick={() => runAction(onOpen)}
                    className={itemClassName}
                >
                    <FileText size={13} className={iconClassName} />
                    Open
                </button>
                <button
                    type="button"
                    onClick={() => runAction(onSplitRight)}
                    className={itemClassName}
                >
                    <Columns2 size={13} className={iconClassName} />
                    Split right
                </button>
                <button
                    type="button"
                    onClick={() => runAction(onSplitDown)}
                    className={itemClassName}
                >
                    <Rows2 size={13} className={iconClassName} />
                    Split down
                </button>
                <div className="my-1 border-t border-[var(--axon-panel-border)]" />
                <button
                    type="button"
                    onClick={() => runAction(onRevealInSidebar)}
                    className={itemClassName}
                >
                    <FolderOpen size={13} className={iconClassName} />
                    Reveal in sidebar
                </button>
            </div>
        </div>,
        document.body,
    );
};
