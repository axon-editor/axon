/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useRef, type ChangeEvent, type ComponentType } from "react";
import {
    Circle,
    Eraser,
    ImagePlus,
    Minus,
    MousePointer2,
    MoveUpRight,
    Pencil,
    Redo2,
    Square,
    StickyNote,
    Type,
    Undo2,
} from "lucide-react";
import type { CanvasTool } from "../model/canvasTools";

interface ToolDefinition {
    id: CanvasTool;
    label: string;
    icon: ComponentType<{ size?: number | string }>;
}

// Order matches the switch keys: select first because it is the safe default
// a user returns to after drawing, eraser last because it destroys work.
const TOOLS: ToolDefinition[] = [
    { id: "select", label: "Select (V)", icon: MousePointer2 },
    { id: "pen", label: "Pen (P)", icon: Pencil },
    { id: "rect", label: "Rectangle (R)", icon: Square },
    { id: "ellipse", label: "Ellipse (O)", icon: Circle },
    { id: "line", label: "Line (L)", icon: Minus },
    { id: "arrow", label: "Arrow (A)", icon: MoveUpRight },
    { id: "text", label: "Text (T)", icon: Type },
    { id: "sticky", label: "Sticky note (S)", icon: StickyNote },
    { id: "eraser", label: "Eraser (E)", icon: Eraser },
];

// The input accept list and the reader's allowed set must stay in sync; SVG
// is excluded there because inline SVG can carry scripts.
const ACCEPTED_IMAGE_TYPES = "image/png,image/jpeg,image/webp,image/gif";

interface Props {
    tool: CanvasTool;
    canUndo: boolean;
    canRedo: boolean;
    onChange: (tool: CanvasTool) => void;
    onUndo: () => void;
    onRedo: () => void;
    onAddImages: (files: File[]) => void;
}

// Floating tool pill in the canvas corner. Pointer presses stop here so
// picking a tool never pans the view or starts a stroke underneath. The image
// button opens the native picker through a hidden file input rather than a
// dedicated tool mode; inserted images land in the viewport center and can be
// dragged and resized like any other item.
export default function CanvasToolbar(props: Props) {
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFiles = (event: ChangeEvent<HTMLInputElement>) => {
        // Copy the FileList into an array before resetting the input; clearing
        // the value lets the user re-pick the exact same file after deleting it.
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";
        // Cancelling the dialog produces an empty list; nothing to insert.
        if (files.length) props.onAddImages(files);
    };

    return (
        <div
            className="axon-popup-surface absolute left-3 top-3 z-10 flex items-center gap-0.5 rounded border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] p-1 shadow-lg"
            onPointerDown={(event) => event.stopPropagation()}
        >
            {TOOLS.map(({ id, label, icon: Icon }) => (
                <button
                    key={id}
                    type="button"
                    title={label}
                    aria-label={label}
                    aria-pressed={props.tool === id}
                    onClick={() => props.onChange(id)}
                    className={`rounded p-1.5 hover:opacity-100 ${
                        props.tool === id
                            ? "bg-[var(--axon-panel-overlay-hover)] opacity-100"
                            : "opacity-60"
                    }`}
                >
                    <Icon size={13} />
                </button>
            ))}
            <span className="mx-0.5 h-4 w-px bg-[var(--axon-panel-border)]" />
            <button
                type="button"
                title="Undo"
                aria-label="Undo"
                disabled={!props.canUndo}
                onClick={props.onUndo}
                className="rounded p-1.5 opacity-60 hover:opacity-100 disabled:opacity-20"
            >
                <Undo2 size={13} />
            </button>
            <button
                type="button"
                title="Redo"
                aria-label="Redo"
                disabled={!props.canRedo}
                onClick={props.onRedo}
                className="rounded p-1.5 opacity-60 hover:opacity-100 disabled:opacity-20"
            >
                <Redo2 size={13} />
            </button>
            <span className="mx-0.5 h-4 w-px bg-[var(--axon-panel-border)]" />
            <button
                type="button"
                title="Insert image"
                aria-label="Insert image"
                onClick={() => fileInputRef.current?.click()}
                className="rounded p-1.5 opacity-60 hover:opacity-100"
            >
                <ImagePlus size={13} />
            </button>
            <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_IMAGE_TYPES}
                multiple
                className="hidden"
                onChange={handleFiles}
            />
        </div>
    );
}
