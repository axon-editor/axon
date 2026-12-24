/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    useRef,
    useState,
    type Dispatch,
    type PointerEvent as ReactPointerEvent,
    type SetStateAction,
} from "react";
import {
    DRAG_THRESHOLD_PX,
    MIN_STROKE_FLAT_LENGTH,
    isShapeTool,
    type CanvasTool,
    type CanvasView,
    type ShapeCanvasTool,
} from "../model/canvasTools";
import type { CanvasStyle } from "../model/canvasStyle";

// Canvas-space gap between recorded stroke points. Closer samples add
// nothing the smoothed curve cannot already express and only bloat payloads.
const MIN_STROKE_POINT_GAP = 1;

export interface DraftShapePreview {
    shape: ShapeCanvasTool;
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface CanvasPoint {
    x: number;
    y: number;
}

interface ShapeDraft {
    shape: ShapeCanvasTool;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
}

interface PanGesture {
    startClientX: number;
    startClientY: number;
    viewX: number;
    viewY: number;
    moved: boolean;
}

interface UseCanvasDraftOptions {
    tool: CanvasTool;
    style: CanvasStyle;
    view: CanvasView;
    setView: Dispatch<SetStateAction<CanvasView>>;
    screenToCanvas: (clientX: number, clientY: number) => CanvasPoint;
    onStrokeComplete: (points: number[], style: CanvasStyle) => void;
    onShapeComplete: (
        shape: ShapeCanvasTool,
        box: DraftShapePreview,
        style: CanvasStyle,
    ) => void;
    onTextDraft: (x: number, y: number) => void;
    onStickyDraft: (x: number, y: number) => void;
    onBackgroundClick: () => void;
}

const boxForShape = (draft: ShapeDraft): DraftShapePreview => {
    if (draft.shape === "line" || draft.shape === "arrow") {
        // Connectors keep the drag start as their origin and store signed width
        // and height, so the arrowhead always sits at the pointer-up end.
        return {
            shape: draft.shape,
            x: draft.startX,
            y: draft.startY,
            width: draft.lastX - draft.startX,
            height: draft.lastY - draft.startY,
        };
    }
    // Rects and ellipses normalize to a positive box no matter which diagonal
    // the drag came from, which matches how SVG rect and ellipse expect sizes.
    return {
        shape: draft.shape,
        x: Math.min(draft.startX, draft.lastX),
        y: Math.min(draft.startY, draft.lastY),
        width: Math.abs(draft.lastX - draft.startX),
        height: Math.abs(draft.lastY - draft.startY),
    };
};

// Background gestures on the canvas: panning, freehand ink, shape drags,
// and the clicks that spawn text or sticky drafts. Items keep their own
// gesture hook because item presses stop propagation before reaching here.
export function useCanvasDraft(options: UseCanvasDraftOptions) {
    const {
        tool,
        style,
        view,
        setView,
        screenToCanvas,
        onStrokeComplete,
        onShapeComplete,
        onTextDraft,
        onStickyDraft,
        onBackgroundClick,
    } = options;
    const [panning, setPanning] = useState(false);
    const [liveStroke, setLiveStroke] = useState<number[] | null>(null);
    const [previewShape, setPreviewShape] = useState<DraftShapePreview | null>(
        null,
    );
    // Gesture state lives in refs so pointermove handlers see the accumulated
    // stroke and drag origin immediately, without waiting for a render.
    const panRef = useRef<PanGesture | null>(null);
    const strokeRef = useRef<number[] | null>(null);
    const shapeRef = useRef<ShapeDraft | null>(null);

    const startPan = (event: ReactPointerEvent<HTMLDivElement>) => {
        // Snapshot the view offset at press time; pan updates apply total pointer
        // delta from this origin so rounding never accumulates drift.
        panRef.current = {
            startClientX: event.clientX,
            startClientY: event.clientY,
            viewX: view.x,
            viewY: view.y,
            moved: false,
        };
        setPanning(true);
        // Capture immediately for panning: unlike item clicks, a pan has no
        // click target beneath it that capture would retarget.
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const backgroundDown = (event: ReactPointerEvent<HTMLDivElement>) => {
        // Middle button always pans so drawing tools keep a way to move around;
        // primary drag pans under select and eraser, while drawing tools consume it.
        if (event.button === 1) {
            startPan(event);
            return;
        }
        // Right and auxiliary buttons are ignored so browser context menus and
        // pen barrel shortcuts do not start accidental strokes.
        if (event.button !== 0) return;
        if (tool === "select" || tool === "eraser") {
            startPan(event);
            return;
        }
        if (tool === "pen") {
            const point = screenToCanvas(event.clientX, event.clientY);
            // The first sample seeds the stroke before React paints the live path;
            // a single tap therefore records nothing and up discards it.
            strokeRef.current = [point.x, point.y];
            setLiveStroke([point.x, point.y]);
            event.currentTarget.setPointerCapture(event.pointerId);
            return;
        }
        if (isShapeTool(tool)) {
            const point = screenToCanvas(event.clientX, event.clientY);
            shapeRef.current = {
                shape: tool,
                startX: point.x,
                startY: point.y,
                lastX: point.x,
                lastY: point.y,
                // Client coordinates are kept beside canvas coordinates because the
                // drag threshold has to be measured in screen pixels at any zoom.
                startClientX: event.clientX,
                startClientY: event.clientY,
                moved: false,
            };
            setPreviewShape({
                shape: tool,
                x: point.x,
                y: point.y,
                width: 0,
                height: 0,
            });
            event.currentTarget.setPointerCapture(event.pointerId);
            return;
        }
        // Text and sticky tools spawn an inline editor at the click point instead
        // of dragging geometry; the editor takes focus and handles the rest.
        const point = screenToCanvas(event.clientX, event.clientY);
        if (tool === "text") {
            onTextDraft(point.x, point.y);
            return;
        }
        if (tool === "sticky") {
            onStickyDraft(point.x, point.y);
        }
    };

    const backgroundMove = (event: ReactPointerEvent<HTMLDivElement>) => {
        const pan = panRef.current;
        if (pan) {
            const dx = event.clientX - pan.startClientX;
            const dy = event.clientY - pan.startClientY;
            // Below the threshold the press is still a potential click, so the view
            // stays put and pointer capture does not swallow the click.
            if (!pan.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
            pan.moved = true;
            setView((current) => ({
                ...current,
                x: pan.viewX + dx,
                y: pan.viewY + dy,
            }));
            return;
        }
        const stroke = strokeRef.current;
        if (stroke) {
            // Coalesced events carry the high-frequency samples the browser
            // buffered between frames; using them keeps curves smooth on fast drags
            // instead of showing one joint per rendered frame.
            const nativeEvent = event.nativeEvent;
            const coalesced =
                typeof nativeEvent.getCoalescedEvents === "function"
                    ? nativeEvent.getCoalescedEvents()
                    : [];
            const samples = coalesced.length ? coalesced : [nativeEvent];
            let appended = false;
            for (const sample of samples) {
                const point = screenToCanvas(sample.clientX, sample.clientY);
                const last = stroke.length - 2;
                const gap = Math.hypot(
                    point.x - stroke[last],
                    point.y - stroke[last + 1],
                );
                // Micro-movements from pen jitter or a held mouse add no visible ink
                // but would double the point payload, so they are skipped.
                if (gap < MIN_STROKE_POINT_GAP) continue;
                stroke.push(point.x, point.y);
                appended = true;
            }
            // Copy on write: React state needs a new array reference to rerender,
            // while the ref keeps growing in place during the gesture.
            if (appended) setLiveStroke([...stroke]);
            return;
        }
        const shape = shapeRef.current;
        if (shape) {
            if (
                !shape.moved &&
                Math.hypot(
                    event.clientX - shape.startClientX,
                    event.clientY - shape.startClientY,
                ) < DRAG_THRESHOLD_PX
            ) {
                // Same threshold as item drags: a click with a shape tool does not
                // leave a zero-size shape behind.
                return;
            }
            shape.moved = true;
            const point = screenToCanvas(event.clientX, event.clientY);
            shape.lastX = point.x;
            shape.lastY = point.y;
            setPreviewShape(boxForShape(shape));
        }
    };

    const backgroundUp = () => {
        const pan = panRef.current;
        if (pan) {
            panRef.current = null;
            setPanning(false);
            // A click on empty canvas (not a drag) clears the current selection;
            // panning with the eraser never changes selection.
            if (!pan.moved && tool === "select") onBackgroundClick();
            return;
        }
        const stroke = strokeRef.current;
        if (stroke) {
            strokeRef.current = null;
            setLiveStroke(null);
            // A pen press that never moved renders as nothing; dropping it keeps
            // stray clicks from leaving invisible rows.
            if (stroke.length >= MIN_STROKE_FLAT_LENGTH)
                onStrokeComplete(stroke, style);
            return;
        }
        const shape = shapeRef.current;
        if (shape) {
            shapeRef.current = null;
            setPreviewShape(null);
            // Only real drags become shapes; the preview disappears either way.
            if (shape.moved)
                onShapeComplete(shape.shape, boxForShape(shape), style);
        }
    };

    const backgroundCancel = () => {
        // Pointer cancel (focus loss, touch interruption) abandons everything in
        // progress instead of committing a half-drawn stroke.
        panRef.current = null;
        setPanning(false);
        strokeRef.current = null;
        setLiveStroke(null);
        shapeRef.current = null;
        setPreviewShape(null);
    };

    return {
        panning,
        liveStroke,
        previewShape,
        backgroundDown,
        backgroundMove,
        backgroundUp,
        backgroundCancel,
    };
}
