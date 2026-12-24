/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    useCallback,
    useEffect,
    useState,
    type Dispatch,
    type MutableRefObject,
    type RefObject,
    type SetStateAction,
} from "react";
import type { CanvasView } from "../model/canvasTools";

const MIN_SCALE = 0.25;
const MAX_SCALE = 2.5;
// Multiplicative step per button press; ten percent keeps large jumps feeling
// manageable instead of snapping between fixed zooms.
const ZOOM_STEP = 1.1;
// Wheel deltas arrive as small trackpad increments or large mouse notches.
// Scaling the factor exponentially by delta keeps both smooth; the previous
// fixed step per event made a two-finger scroll rocket between zoom bounds.
const WHEEL_ZOOM_SENSITIVITY = 0.0015;
const INITIAL_VIEW: CanvasView = { x: 0, y: 0, scale: 1 };

const clampScale = (scale: number) =>
    // Clamping inside the updater (not on the raw wheel delta) means pinching
    // near a limit never builds up hidden zoom debt past the bounds.
    Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

// View transform for the board: wheel zoom keeps the point under the cursor
// anchored, and the zoom buttons keep the viewport center anchored. Shared
// by cards, vectors, HTML items, and the grid so everything stays in one
// coordinate space.
export function useCanvasView(
    containerRef: RefObject<HTMLDivElement | null>,
    viewCache?: MutableRefObject<CanvasView | null>,
) {
    const [view, setViewState] = useState<CanvasView>(
        () => viewCache?.current ?? INITIAL_VIEW,
    );

    // Writing the cache inside the updater keeps it current synchronously, so a
    // fullscreen portal remount (which happens right after a click) restores the
    // exact zoom and pan instead of snapping back to 100%.
    const updateView: Dispatch<SetStateAction<CanvasView>> = useCallback(
        (action) => {
            setViewState((current) => {
                const next =
                    typeof action === "function"
                        ? (action as (current: CanvasView) => CanvasView)(
                              current,
                          )
                        : action;
                if (viewCache) viewCache.current = next;
                return next;
            });
        },
        [viewCache],
    );

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        // React registers wheel listeners passively, so a raw non-passive
        // listener is required to preventDefault; without that the wheel zoom
        // would also scroll the surrounding sidebar or pane.
        const handleWheel = (event: WheelEvent) => {
            event.preventDefault();
            // Horizontal scroll should not zoom at all; the sign-only step treated
            // deltaY === 0 as a scroll-up and jumped the zoom in.
            if (event.deltaY === 0) return;
            // Scroll up zooms in and scroll down zooms out, matching map and design
            // tools; the exponential keeps small trackpad deltas proportional.
            const factor = Math.exp(-event.deltaY * WHEEL_ZOOM_SENSITIVITY);
            const rect = container.getBoundingClientRect();
            // Pointer position is relative to the container, not the window,
            // because view.x and view.y are also container-local offsets.
            const pointerX = event.clientX - rect.left;
            const pointerY = event.clientY - rect.top;
            updateView((current) => {
                const scale = clampScale(current.scale * factor);
                if (scale === current.scale) {
                    // Already at a zoom bound: skip the state update so the board
                    // does not rerender on every extra wheel tick.
                    return current;
                }
                // Keep the canvas point under the pointer fixed on screen while the
                // scale changes: new offset solves pointer = point * scale + offset.
                const ratio = scale / current.scale;
                return {
                    scale,
                    x: pointerX - (pointerX - current.x) * ratio,
                    y: pointerY - (pointerY - current.y) * ratio,
                };
            });
        };
        container.addEventListener("wheel", handleWheel, { passive: false });
        return () => container.removeEventListener("wheel", handleWheel);
    }, [containerRef, updateView, viewCache]);

    const screenToCanvas = (clientX: number, clientY: number) => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return { x: 0, y: 0 };
        // Subtract the pan offset before dividing by scale because the transform
        // is translate(view.x, view.y) then scale(view.scale) around the origin.
        return {
            x: (clientX - rect.left - view.x) / view.scale,
            y: (clientY - rect.top - view.y) / view.scale,
        };
    };

    const zoomAtCenter = (factor: number) => {
        const rect = containerRef.current?.getBoundingClientRect();
        const centerX = (rect?.width ?? 0) / 2;
        const centerY = (rect?.height ?? 0) / 2;
        updateView((current) => {
            const scale = clampScale(current.scale * factor);
            // Same anchor equation as wheel zoom, but anchored on the viewport
            // center so keyboard and button zooms feel centered.
            const ratio = scale / current.scale;
            return {
                scale,
                x: centerX - (centerX - current.x) * ratio,
                y: centerY - (centerY - current.y) * ratio,
            };
        });
    };

    const setViewDirect: Dispatch<SetStateAction<CanvasView>> = (next) =>
        // Exposed so pan gestures can write the view through the same setter
        // that the wheel and zoom buttons use.
        updateView(next);

    return {
        view,
        setView: setViewDirect,
        screenToCanvas,
        zoomIn: () => zoomAtCenter(ZOOM_STEP),
        zoomOut: () => zoomAtCenter(1 / ZOOM_STEP),
        resetView: () => updateView(INITIAL_VIEW),
    };
}
