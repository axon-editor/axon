/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Draggable divider between editor panes.
// Horizontal divider resizes panes left/right.
// Vertical divider resizes panes top/bottom.
// Uses pointer capture so drag works even if mouse leaves the element.
// Double click or arrow keys gives a keyboard-friendly equalize and nudge path.
import { useEffect, useRef } from "react";

// Matches one comfortable keyboard nudge without making a single key press
// throw a pane across the editor. Pointer resize already has pixel-precise
// motion, so the keyboard only needs a predictable step size.
const KEYBOARD_RESIZE_STEP_PX = 24;

interface Props {
    direction: "horizontal" | "vertical";
    onResize: (delta: number) => void;
    onResizeEnd?: () => void;
    onEqualize?: () => void;
}

export default function PaneDivider({
    direction,
    onResize,
    onResizeEnd,
    onEqualize,
}: Props) {
    const dragging = useRef(false);
    const lastPos = useRef(0);
    const pendingDelta = useRef(0);
    const resizeFrame = useRef<number | null>(null);

    // Flush only once per animation frame. Pointer events can arrive faster than
    // the display refresh rate, and letting each one trigger a React update would
    // make every visible Monaco editor recalculate its layout redundantly.
    const flushResize = () => {
        resizeFrame.current = null;
        const delta = pendingDelta.current;
        pendingDelta.current = 0;
        if (delta !== 0) onResize(delta);
    };

    useEffect(() => {
        return () => {
            // Pointer capture can disappear when a pane unmounts mid drag, for
            // example when a workspace switch closes the whole editor. Reset the
            // global body styles here so the rest of the app does not keep a resize
            // cursor or disabled text selection.
            document.body.style.cursor = "";
            document.body.style.userSelect = "";
            if (resizeFrame.current !== null) {
                window.cancelAnimationFrame(resizeFrame.current);
            }
        };
    }, []);

    const handlePointerDown = (e: React.PointerEvent) => {
        dragging.current = true;
        lastPos.current = direction === "horizontal" ? e.clientX : e.clientY;
        // Pointer capture keeps move events flowing to this divider even when the
        // cursor crosses a Monaco iframe or leaves the narrow hit strip.
        e.currentTarget.setPointerCapture(e.pointerId);
        // Body level cursor and selection locks prevent text selection and cursor
        // flicker while the divider itself moves away from the pointer.
        document.body.style.cursor =
            direction === "horizontal" ? "col-resize" : "row-resize";
        document.body.style.userSelect = "none";
        e.preventDefault();
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        if (!dragging.current) return;
        const current = direction === "horizontal" ? e.clientX : e.clientY;
        const delta = current - lastPos.current;
        lastPos.current = current;
        pendingDelta.current += delta;
        if (resizeFrame.current === null) {
            // Monaco lays itself out after the flex tracks change. Limiting React size
            // updates to one per paint keeps divider motion smooth and avoids asking all
            // visible editors to recalculate dimensions for every raw pointer event.
            resizeFrame.current = window.requestAnimationFrame(flushResize);
        }
    };

    const stopDragging = () => {
        // Lost pointer capture and pointer up can both fire for one gesture. The
        // guard prevents committing sizes twice and resetting body styles after
        // another divider has already started a new drag.
        if (!dragging.current && resizeFrame.current === null) return;
        dragging.current = false;
        if (resizeFrame.current !== null) {
            window.cancelAnimationFrame(resizeFrame.current);
            flushResize();
        }
        // Callers persist the final weights on end. Doing it here rather than on
        // every frame lets the drag stay local while still surviving a reload.
        onResizeEnd?.();
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        const isHorizontal = direction === "horizontal";
        const arrowKeys = isHorizontal
            ? {
                  ArrowLeft: -KEYBOARD_RESIZE_STEP_PX,
                  ArrowRight: KEYBOARD_RESIZE_STEP_PX,
              }
            : {
                  ArrowUp: -KEYBOARD_RESIZE_STEP_PX,
                  ArrowDown: KEYBOARD_RESIZE_STEP_PX,
              };
        const delta = arrowKeys[event.key as keyof typeof arrowKeys];
        if (!delta) return;
        event.preventDefault();
        // Keyboard nudges are discrete, so apply and commit in the same event.
        // Pointer drags defer the commit until pointer up.
        onResize(delta);
        onResizeEnd?.();
    };

    return (
        <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={stopDragging}
            onPointerCancel={stopDragging}
            onLostPointerCapture={stopDragging}
            onDoubleClick={onEqualize}
            onKeyDown={handleKeyDown}
            role="separator"
            tabIndex={0}
            aria-label="Resize editor panes"
            aria-orientation={
                direction === "horizontal" ? "vertical" : "horizontal"
            }
            className={`group relative z-20 shrink-0 touch-none outline-none focus-visible:ring-1 focus-visible:ring-[var(--axon-syntax-function)] ${
                direction === "horizontal"
                    ? "h-full w-2 cursor-col-resize"
                    : "h-2 w-full cursor-row-resize"
            }`}
        >
            <div
                className={`absolute bg-[var(--axon-panel-border)] transition-colors group-hover:bg-[var(--axon-syntax-function)] group-active:bg-[var(--axon-syntax-function)] ${
                    direction === "horizontal"
                        ? "inset-y-0 left-1/2 w-px -translate-x-1/2"
                        : "inset-x-0 top-1/2 h-px -translate-y-1/2"
                }`}
            />
        </div>
    );
}
