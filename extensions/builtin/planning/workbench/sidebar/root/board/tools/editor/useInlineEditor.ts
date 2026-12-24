/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useRef, useState } from "react";
import type {
    PlanningBoardItem,
    SavePlanningBoardItemInput,
} from "@axon-editor/shared/planning/planning";
import {
    STICKY_DEFAULT_HEIGHT,
    STICKY_DEFAULT_WIDTH,
    STICKY_FONT_SIZE,
    TEXT_DEFAULT_WIDTH,
    TEXT_FONT_SIZE,
    TEXT_LINE_HEIGHT,
} from "../model/canvasStyle";

// Textarea scrollHeight jitters by a fraction of a pixel between renders;
// anything smaller than this is not a real height change worth saving.
const HEIGHT_EPSILON_PX = 1;

export interface InlineEditorState {
    itemId: string | null;
    kind: "text" | "sticky";
    x: number;
    y: number;
    width: number;
    height: number;
    color: string;
    fontSize: number;
    text: string;
    originalText: string;
    originalHeight: number;
}

interface UseInlineEditorOptions {
    saveItem: (input: SavePlanningBoardItemInput) => Promise<void> | void;
    deleteItem: (id: string) => Promise<void> | void;
}

// Text and sticky notes edit directly on the canvas. A state ref runs
// beside React state because pointer blur and keyboard commit can land
// before the last keystroke render commits the draft.
export function useInlineEditor(options: UseInlineEditorOptions) {
    const { saveItem, deleteItem } = options;
    const [editor, setEditor] = useState<InlineEditorState | null>(null);
    const editorRef = useRef<InlineEditorState | null>(null);

    const updateEditor = (next: InlineEditorState | null) => {
        // Ref updates synchronously so commit handlers always see the newest
        // text even when React has not re-rendered the textarea yet.
        editorRef.current = next;
        setEditor(next);
    };

    const startTextDraft = (x: number, y: number, color: string) => {
        updateEditor({
            // itemId stays null until commit creates the row; this separates an
            // unsaved text draft from editing an existing item on cancel.
            itemId: null,
            kind: "text",
            x,
            y,
            width: TEXT_DEFAULT_WIDTH,
            // Start one line tall; the textarea measures itself and commit writes
            // the final height once the user finishes typing.
            height: Math.ceil(TEXT_FONT_SIZE * TEXT_LINE_HEIGHT),
            color,
            fontSize: TEXT_FONT_SIZE,
            text: "",
            originalText: "",
            originalHeight: 0,
        });
    };

    const startStickyDraft = (x: number, y: number, color: string) => {
        updateEditor({
            itemId: null,
            kind: "sticky",
            x,
            y,
            width: STICKY_DEFAULT_WIDTH,
            height: STICKY_DEFAULT_HEIGHT,
            // Sticky color comes from the pastel palette, separate from ink color.
            color,
            fontSize: STICKY_FONT_SIZE,
            text: "",
            originalText: "",
            originalHeight: 0,
        });
    };

    const startItemEdit = (item: PlanningBoardItem) => {
        if (item.kind === "text") {
            updateEditor({
                itemId: item.id,
                kind: "text",
                x: item.payload.x,
                y: item.payload.y,
                width: item.payload.width,
                height: item.payload.height,
                color: item.payload.color,
                fontSize: item.payload.fontSize,
                text: item.payload.text,
                // Original values let commit skip IPC when a double click was
                // cancelled with Esc or committed unchanged.
                originalText: item.payload.text,
                originalHeight: item.payload.height,
            });
            return;
        }
        if (item.kind === "sticky") {
            updateEditor({
                itemId: item.id,
                kind: "sticky",
                x: item.payload.x,
                y: item.payload.y,
                width: item.payload.width,
                height: item.payload.height,
                color: item.payload.color,
                // Sticky font size is fixed by design and not stored in its payload.
                fontSize: STICKY_FONT_SIZE,
                text: item.payload.text,
                originalText: item.payload.text,
                originalHeight: item.payload.height,
            });
        }
    };

    const updateText = (text: string) => {
        const current = editorRef.current;
        // Ignore stray change events after commit has already closed the editor.
        if (!current) return;
        updateEditor({ ...current, text });
    };

    const cancel = () => {
        // Esc abandons the draft without writing; existing items keep their
        // last saved text and brand-new drafts vanish.
        updateEditor(null);
    };

    const commit = (measuredHeight?: number) => {
        const current = editorRef.current;
        if (!current) return;
        // Close before awaiting persistence so a blur right after Cmd+Enter does
        // not trigger a second commit for the same editor instance.
        updateEditor(null);
        const text = current.text;
        if (!current.itemId) {
            // Brand-new text and sticky notes only exist once they contain text;
            // an accidental single click with the text tool leaves no empty row.
            if (!text.trim()) return;
            if (current.kind === "text") {
                void saveItem({
                    kind: "text",
                    payload: {
                        x: current.x,
                        y: current.y,
                        width: current.width,
                        height: measuredHeight ?? current.height,
                        text,
                        color: current.color,
                        fontSize: current.fontSize,
                    },
                });
                return;
            }
            void saveItem({
                kind: "sticky",
                payload: {
                    x: current.x,
                    y: current.y,
                    width: current.width,
                    height: current.height,
                    text,
                    color: current.color,
                },
            });
            return;
        }
        if (current.kind === "text") {
            if (!text.trim()) {
                // Clearing an existing text box deletes it: an invisible text item
                // would still catch double clicks and clutter the selection overlay.
                void deleteItem(current.itemId);
                return;
            }
            const height = measuredHeight ?? current.originalHeight;
            if (
                text === current.originalText &&
                Math.abs(height - current.originalHeight) < HEIGHT_EPSILON_PX
            ) {
                // Nothing meaningful changed; skipping the save avoids a needless
                // IPC round trip and prevents updatedAt churn on simple clicks.
                return;
            }
            void saveItem({
                id: current.itemId,
                kind: "text",
                payload: {
                    x: current.x,
                    y: current.y,
                    width: current.width,
                    height,
                    text,
                    color: current.color,
                    fontSize: current.fontSize,
                },
            });
            return;
        }
        if (text === current.originalText) return;
        void saveItem({
            id: current.itemId,
            kind: "sticky",
            payload: {
                x: current.x,
                y: current.y,
                width: current.width,
                height: current.height,
                text,
                color: current.color,
            },
        });
    };

    return {
        editor,
        startTextDraft,
        startStickyDraft,
        startItemEdit,
        updateText,
        commit,
        cancel,
    };
}
