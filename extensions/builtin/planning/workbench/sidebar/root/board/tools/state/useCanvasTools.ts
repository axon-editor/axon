/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    useCallback,
    useEffect,
    useState,
    type Dispatch,
    type MouseEvent as ReactMouseEvent,
    type RefObject,
    type SetStateAction,
} from "react";
import type {
    PlanningBoardItem,
    SavePlanningBoardItemInput,
} from "@axon-editor/shared/planning/planning";
import { useBoardItems } from "../../../../../state/useBoardItems";
import {
    CANVAS_TOOL_SHORTCUTS,
    isShapeTool,
    type CanvasTool,
    type CanvasView,
    type ShapeCanvasTool,
} from "../model/canvasTools";
import {
    DEFAULT_CANVAS_STYLE,
    IMAGE_MAX_DISPLAY_WIDTH,
    type CanvasStyle,
} from "../model/canvasStyle";
import { readBoardImageFile } from "../image/readBoardImageFile";
import { useInlineEditor } from "../editor/useInlineEditor";
import { useCanvasDraft, type DraftShapePreview } from "./useCanvasDraft";
import { useItemGestures } from "./useItemGestures";

// Multiple selected files cascade diagonally so each imported image remains
// visible instead of stacking every file on the exact same center point.
const IMAGE_CASCADE_OFFSET = 24;
// Used when a pasted or dragged image has no filename to describe it.
const DEFAULT_IMAGE_ALT = "Image";

interface UseCanvasToolsOptions {
    folderPath: string;
    view: CanvasView;
    setView: Dispatch<SetStateAction<CanvasView>>;
    containerRef: RefObject<HTMLDivElement | null>;
    screenToCanvas: (
        clientX: number,
        clientY: number,
    ) => { x: number; y: number };
}

// Orchestrates the whole canvas feature: tool and style state, board item
// persistence, selection, inline text editing, and the two gesture hooks.
// Layers and toolbar components only receive props and callbacks from here.
export function useCanvasTools(options: UseCanvasToolsOptions) {
    const { folderPath, view, setView, containerRef, screenToCanvas } = options;
    // All board geometry shares one persistence hook so optimistic writes and
    // pending-erase handling stay identical across every item kind.
    const { items, saveItem, deleteItem, undo, redo, canUndo, canRedo } =
        useBoardItems(folderPath);
    const [tool, setTool] = useState<CanvasTool>("select");
    const [style, setStyle] = useState<CanvasStyle>(DEFAULT_CANVAS_STYLE);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const editor = useInlineEditor({ saveItem, deleteItem });

    useEffect(() => {
        if (selectedId && !items.some((item) => item.id === selectedId)) {
            // The selected row can disappear through the eraser, Delete, or a failed
            // write being rolled back. Dropping the stale id keeps the selection
            // overlay from pointing at a deleted item.
            setSelectedId(null);
        }
    }, [items, selectedId]);

    const changeTool = useCallback((next: CanvasTool) => {
        setTool(next);
        // Selection handles only make sense under the select tool; clearing on
        // switch avoids restyling an off-screen selection by accident.
        if (next !== "select") setSelectedId(null);
    }, []);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            // Typing anywhere else (the detail drawer, the editor, the inline
            // textarea) must not steal the keystroke just because the board is up.
            if (
                target instanceof HTMLInputElement ||
                target instanceof HTMLTextAreaElement ||
                target?.isContentEditable
            ) {
                return;
            }
            // Undo and redo own the platform chord only while the canvas has focus;
            // text fields above keep their native input history.
            if (
                (event.metaKey || event.ctrlKey) &&
                !event.altKey &&
                event.key.toLowerCase() === "z"
            ) {
                event.preventDefault();
                if (event.shiftKey) redo();
                else undo();
                return;
            }
            // Other shortcuts are bare letters and Delete; modifier combos belong
            // to the editor or OS (Cmd+S) and must pass through untouched.
            if (event.metaKey || event.ctrlKey || event.altKey) return;
            if (event.key === "Escape") {
                if (!selectedId) return;
                // Esc clears the selection before it can reach the fullscreen or
                // drawer handlers registered on the bubble phase.
                event.stopPropagation();
                setSelectedId(null);
                return;
            }
            if (event.key === "Delete" || event.key === "Backspace") {
                if (!selectedId) return;
                // Stop the browser's back-navigation on Backspace and the board's
                // other listeners from seeing a delete that was already handled.
                event.preventDefault();
                event.stopPropagation();
                void deleteItem(selectedId);
                setSelectedId(null);
                return;
            }
            const next = CANVAS_TOOL_SHORTCUTS[event.key.toLowerCase()];
            // Keys outside the shortcut table (including modifier-free letters
            // reserved for future tools) simply do nothing.
            if (next) changeTool(next);
        };
        // Capture phase runs before fullscreen's Esc listener and before inputs
        // inside the drawer could otherwise consume the key first.
        document.addEventListener("keydown", onKeyDown, true);
        return () => document.removeEventListener("keydown", onKeyDown, true);
    }, [changeTool, deleteItem, redo, selectedId, undo]);

    const handleStrokeComplete = (
        points: number[],
        strokeStyle: CanvasStyle,
    ) => {
        // Stroke keeps the pen tool active so several strokes can be drawn in a
        // row without reselecting the tool each time.
        const input: SavePlanningBoardItemInput = {
            kind: "stroke",
            payload: {
                points,
                color: strokeStyle.color,
                width: strokeStyle.width,
            },
        };
        void saveItem(input);
    };

    const handleShapeComplete = (
        shape: ShapeCanvasTool,
        box: DraftShapePreview,
        shapeStyle: CanvasStyle,
    ) => {
        // A shape with zero area in both directions is a degenerate click-and-
        // release; skip it rather than storing an invisible row. Lines may have
        // a zero width (vertical) or zero height (horizontal) and are still valid.
        if (box.width === 0 && box.height === 0) return;
        const input: SavePlanningBoardItemInput = {
            kind: "shape",
            payload: {
                shape,
                x: box.x,
                y: box.y,
                width: box.width,
                height: box.height,
                color: shapeStyle.color,
                strokeWidth: shapeStyle.width,
                filled: shapeStyle.filled,
            },
        };
        void saveItem(input);
        // Shape tools are one-shot: after drawing a rectangle the pointer returns
        // to select so the user can immediately move or restyle what they drew.
        changeTool("select");
    };

    const handleTextDraft = (x: number, y: number) => {
        // Spawn the inline editor and fall back to select so the committed text
        // is ready to move without another key press.
        editor.startTextDraft(x, y, style.color);
        changeTool("select");
    };

    const handleStickyDraft = (x: number, y: number) => {
        // Sticky notes use the pastel sticky palette, not the ink color.
        editor.startStickyDraft(x, y, style.stickyColor);
        changeTool("select");
    };

    const handleBackgroundClick = () => {
        // Clicking empty canvas under select clears selection; drawing tools never
        // reach this because their background gestures produce items instead.
        setSelectedId(null);
    };

    const draft = useCanvasDraft({
        tool,
        style,
        view,
        setView,
        screenToCanvas,
        onStrokeComplete: handleStrokeComplete,
        onShapeComplete: handleShapeComplete,
        onTextDraft: handleTextDraft,
        onStickyDraft: handleStickyDraft,
        onBackgroundClick: handleBackgroundClick,
    });

    // Look up the base row before gestures because resize handles need the
    // stored payload, while the preview overlay below needs the live position.
    const baseSelectedItem = selectedId
        ? (items.find((item) => item.id === selectedId) ?? null)
        : null;

    const gestures = useItemGestures({
        tool,
        view,
        screenToCanvas,
        selectedItem: baseSelectedItem,
        setSelectedId,
        saveItem,
        deleteItem,
    });

    const preview = gestures.previewItem;
    const effectiveItems = preview
        ? items.map((item) => {
              // Only the item being dragged or resized swaps to its preview payload;
              // every other row keeps its stored reference so memoized layers stay
              // cheap while a gesture streams pointer moves.
              if (item.id !== preview.id) return item;
              return { ...item, payload: preview.payload } as PlanningBoardItem;
          })
        : items;
    const selectedItem = selectedId
        ? (effectiveItems.find((item) => item.id === selectedId) ?? null)
        : null;

    // The style bar mirrors the selected item's own style when one is selected,
    // and the active tool's defaults otherwise. Sticky notes use their own color
    // palette; images have no restylable attributes at all.
    const stickyMode = selectedItem
        ? selectedItem.kind === "sticky"
        : tool === "sticky";
    const activeColor =
        selectedItem && selectedItem.kind !== "image"
            ? selectedItem.payload.color
            : stickyMode
              ? style.stickyColor
              : style.color;
    const activeWidth =
        selectedItem?.kind === "stroke"
            ? selectedItem.payload.width
            : selectedItem?.kind === "shape"
              ? selectedItem.payload.strokeWidth
              : style.width;
    const activeFilled =
        selectedItem?.kind === "shape"
            ? selectedItem.payload.filled
            : style.filled;
    const showWidth =
        tool === "pen" ||
        isShapeTool(tool) ||
        selectedItem?.kind === "stroke" ||
        selectedItem?.kind === "shape";
    const showFill = isShapeTool(tool) || selectedItem?.kind === "shape";

    const setColor = (color: string) => {
        if (stickyMode) {
            // Sticky mode remembers its own last color so switching back and forth
            // between ink and notes keeps both palettes where the user left them.
            setStyle((current) => ({ ...current, stickyColor: color }));
        } else {
            setStyle((current) => ({ ...current, color }));
        }
        // With nothing selected the click only updates the future tool defaults.
        if (!selectedItem) return;
        switch (selectedItem.kind) {
            case "stroke":
                // Restyle writes the whole payload back with only color replaced;
                // points and width stay as they were.
                void saveItem({
                    id: selectedItem.id,
                    kind: "stroke",
                    payload: { ...selectedItem.payload, color },
                });
                break;
            case "shape":
                void saveItem({
                    id: selectedItem.id,
                    kind: "shape",
                    payload: { ...selectedItem.payload, color },
                });
                break;
            case "text":
                void saveItem({
                    id: selectedItem.id,
                    kind: "text",
                    payload: { ...selectedItem.payload, color },
                });
                break;
            case "sticky":
                void saveItem({
                    id: selectedItem.id,
                    kind: "sticky",
                    payload: { ...selectedItem.payload, color },
                });
                break;
            case "image":
                // Images ignore ink colors; the style bar hides color controls for
                // them anyway, but the switch stays exhaustive.
                break;
        }
    };

    const setWidth = (width: number) => {
        setStyle((current) => ({ ...current, width }));
        if (selectedItem?.kind === "stroke") {
            // Strokes store line thickness as width, shapes as strokeWidth.
            void saveItem({
                id: selectedItem.id,
                kind: "stroke",
                payload: { ...selectedItem.payload, width },
            });
        } else if (selectedItem?.kind === "shape") {
            void saveItem({
                id: selectedItem.id,
                kind: "shape",
                payload: { ...selectedItem.payload, strokeWidth: width },
            });
        }
    };

    const setFill = (filled: boolean) => {
        setStyle((current) => ({ ...current, filled }));
        if (selectedItem?.kind === "shape") {
            void saveItem({
                id: selectedItem.id,
                kind: "shape",
                payload: { ...selectedItem.payload, filled },
            });
        }
    };

    const handleItemDoubleClick = (
        event: ReactMouseEvent<Element>,
        item: PlanningBoardItem,
    ) => {
        // Double click only opens inline editing under select; under drawing
        // tools the same press should fall through to the canvas.
        if (tool !== "select") return;
        if (item.kind !== "text" && item.kind !== "sticky") return;
        // Stop before the background click clears selection for the item that
        // was just opened for editing.
        event.stopPropagation();
        editor.startItemEdit(item);
    };

    const addImages = async (
        files: File[],
        anchor?: { x: number; y: number },
    ) => {
        // Drop positions are already canvas coordinates; toolbar inserts land at
        // the viewport center, converted through the inverse view transform.
        const rect = containerRef.current?.getBoundingClientRect();
        const dropPoint = anchor ?? {
            x: rect ? (rect.width / 2 - view.x) / view.scale : 0,
            y: rect ? (rect.height / 2 - view.y) / view.scale : 0,
        };
        // Filter here as well as in the input accept attribute because drag-drop
        // can carry any file type from Finder.
        const imageFiles = files.filter((file) =>
            file.type.startsWith("image/"),
        );
        let cascade = 0;
        for (const file of imageFiles) {
            // Sequential processing keeps the cascade order deterministic and
            // avoids decoding several large screenshots into canvases at once.
            const image = await readBoardImageFile(file);
            // Unsupported or broken files are skipped without aborting the batch.
            if (!image) continue;
            const width = Math.min(image.width, IMAGE_MAX_DISPLAY_WIDTH);
            // Height follows the original aspect ratio at the capped display width.
            const height = (image.height / image.width) * width;
            const offset = cascade * IMAGE_CASCADE_OFFSET;
            await saveItem({
                kind: "image",
                payload: {
                    x: dropPoint.x - width / 2 + offset,
                    y: dropPoint.y - height / 2 + offset,
                    width,
                    height,
                    src: image.src,
                    // The original filename becomes alt text for accessibility and
                    // gives the payload a readable label in diagnostics.
                    alt: file.name || DEFAULT_IMAGE_ALT,
                },
            });
            cascade += 1;
        }
    };

    return {
        tool,
        setTool: changeTool,
        style,
        selectedItem,
        items: effectiveItems,
        panning: draft.panning,
        liveStroke: draft.liveStroke,
        previewShape: draft.previewShape,
        editor: editor.editor,
        undo,
        redo,
        canUndo,
        canRedo,
        backgroundDown: draft.backgroundDown,
        backgroundMove: draft.backgroundMove,
        backgroundUp: draft.backgroundUp,
        backgroundCancel: draft.backgroundCancel,
        itemDown: gestures.itemDown,
        itemMove: gestures.itemMove,
        itemUp: gestures.itemUp,
        handleDown: gestures.handleDown,
        handleMove: gestures.handleMove,
        handleUp: gestures.handleUp,
        onItemDoubleClick: handleItemDoubleClick,
        selectItem: (item: PlanningBoardItem) => setSelectedId(item.id),
        deleteItem,
        onEditorTextChange: editor.updateText,
        onEditorCommit: editor.commit,
        onEditorCancel: editor.cancel,
        addImages,
        styleBar: {
            // Palette picks which color list the style bar shows; the other flags
            // hide width and fill controls for tools that do not use them.
            palette: stickyMode ? ("sticky" as const) : ("ink" as const),
            color: activeColor,
            width: activeWidth,
            filled: activeFilled,
            showWidth,
            showFill,
            onColor: setColor,
            onWidth: setWidth,
            onFill: setFill,
        },
    };
}
