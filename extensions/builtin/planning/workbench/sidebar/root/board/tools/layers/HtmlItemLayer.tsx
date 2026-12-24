/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    useEffect,
    useRef,
    type ChangeEvent,
    type FocusEvent,
    type KeyboardEvent,
    type MouseEvent as ReactMouseEvent,
    type PointerEvent as ReactPointerEvent,
} from "react";
import type { PlanningBoardItem } from "@axon-editor/shared/planning/planning";
import type { CanvasTool, CanvasView } from "../model/canvasTools";
import {
    SELECTION_COLOR,
    STICKY_FONT_SIZE,
    STICKY_TEXT_COLOR,
    TEXT_LINE_HEIGHT,
} from "../model/canvasStyle";
import type { InlineEditorState } from "../editor/useInlineEditor";

const STICKY_PADDING = 12;
const STICKY_RADIUS = 3;
// Sits above item layers but below the selection overlay and floating bars.
const INLINE_EDITOR_Z_INDEX = 5;
// Soft shadows lift notes and pictures off the dotted grid without drawing
// borders around them in both light and dark themes.
const STICKY_SHADOW = "0 6px 16px rgba(0, 0, 0, 0.18)";
const IMAGE_SHADOW = "0 4px 14px rgba(0, 0, 0, 0.18)";
// Text boxes grow with their content, so clipping is disabled rather than
// hiding lines when a measured height lags one frame behind.
const TEXT_OVERFLOW = "visible";

interface TextareaProps {
    editor: InlineEditorState;
    onTextChange: (text: string) => void;
    onCommit: (measuredHeight?: number) => void;
    onCancel: () => void;
}

const autoSize = (element: HTMLTextAreaElement) => {
    // Reset height before reading scrollHeight; leaving the previous height in
    // place would make the box unable to shrink when lines are deleted.
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
};

function InlineEditor({
    editor,
    onTextChange,
    onCommit,
    onCancel,
}: TextareaProps) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        if (editor.kind === "text") autoSize(textarea);
        // Focus and place the caret at the end whenever a new editor opens or a
        // different item is picked for editing, so typing replaces nothing.
        textarea.focus();
        const end = textarea.value.length;
        textarea.setSelectionRange(end, end);
    }, [editor.itemId, editor.kind]);

    const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
        // Text boxes auto-grow while typing; sticky notes keep their fixed box
        // and scroll-hidden overflow so their size stays where the user put it.
        if (editor.kind === "text") autoSize(event.currentTarget);
        onTextChange(event.currentTarget.value);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === "Escape") {
            // Escape cancels only the inline edit and stops before the board's
            // capture handler could clear selection or exit fullscreen.
            event.preventDefault();
            event.stopPropagation();
            onCancel();
            return;
        }
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            // Cmd/Ctrl+Enter commits multi-line text; plain Enter still inserts a
            // newline because planning notes are often several lines.
            event.preventDefault();
            event.stopPropagation();
            onCommit(event.currentTarget.scrollHeight);
        }
    };

    const handleBlur = (event: FocusEvent<HTMLTextAreaElement>) => {
        // Clicking anywhere else commits, matching how other canvas editors save
        // when the user moves on. Sticky notes do not need a measured height.
        onCommit(
            editor.kind === "text"
                ? event.currentTarget.scrollHeight
                : undefined,
        );
    };

    if (editor.kind === "sticky") {
        return (
            <div
                className="absolute"
                style={{
                    left: editor.x,
                    top: editor.y,
                    width: editor.width,
                    height: editor.height,
                    zIndex: INLINE_EDITOR_Z_INDEX,
                    pointerEvents: "auto",
                }}
            >
                <textarea
                    ref={textareaRef}
                    value={editor.text}
                    onChange={handleChange}
                    onKeyDown={handleKeyDown}
                    onBlur={handleBlur}
                    onPointerDown={(event) => event.stopPropagation()}
                    placeholder="Write a note..."
                    className="absolute inset-0 resize-none overflow-hidden outline-none"
                    style={{
                        background: editor.color,
                        color: STICKY_TEXT_COLOR,
                        padding: STICKY_PADDING,
                        boxSizing: "border-box",
                        borderRadius: STICKY_RADIUS,
                        boxShadow: STICKY_SHADOW,
                        fontSize: STICKY_FONT_SIZE,
                        lineHeight: TEXT_LINE_HEIGHT,
                        fontFamily: "inherit",
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-word",
                        userSelect: "text",
                    }}
                />
            </div>
        );
    }

    return (
        <div
            className="absolute"
            style={{
                left: editor.x,
                top: editor.y,
                width: editor.width,
                zIndex: INLINE_EDITOR_Z_INDEX,
                pointerEvents: "auto",
            }}
        >
            <textarea
                ref={textareaRef}
                value={editor.text}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                onBlur={handleBlur}
                onPointerDown={(event) => event.stopPropagation()}
                placeholder="Type text..."
                className="block w-full resize-none overflow-hidden bg-transparent p-0 outline-none"
                style={{
                    color: editor.color,
                    border: "none",
                    // Dashed outline marks the active edit box without stealing the
                    // textarea's own outline, which is cleared above.
                    outline: `1px dashed ${SELECTION_COLOR}`,
                    fontSize: editor.fontSize,
                    lineHeight: TEXT_LINE_HEIGHT,
                    fontFamily: "inherit",
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                    userSelect: "text",
                }}
            />
        </div>
    );
}

interface Props {
    items: PlanningBoardItem[];
    editor: InlineEditorState | null;
    view: CanvasView;
    tool: CanvasTool;
    onItemDown: (
        event: ReactPointerEvent<Element>,
        item: PlanningBoardItem,
    ) => void;
    onItemMove: (event: ReactPointerEvent<Element>) => void;
    onItemUp: () => void;
    onItemDoubleClick: (
        event: ReactMouseEvent<Element>,
        item: PlanningBoardItem,
    ) => void;
    onItemContextMenu: (
        event: ReactMouseEvent<Element>,
        item: PlanningBoardItem,
    ) => void;
    onEditorTextChange: (text: string) => void;
    onEditorCommit: (measuredHeight?: number) => void;
    onEditorCancel: () => void;
}

// Text, sticky notes, and images are HTML so text can wrap, edit, and scale
// with native layout instead of SVG text metrics. The layer shares the card
// transform and stays pointer-transparent except for the items themselves.
export default function HtmlItemLayer(props: Props) {
    const { editor } = props;
    // Only select and eraser interact with HTML items; drawing tools let the
    // pointer pass through to the canvas so ink can cross a note or image.
    const interactive = props.tool === "select" || props.tool === "eraser";
    // CSS transform order matches the SVG layer's translate then scale so items
    // line up with vectors and cards under any pan/zoom combination.
    const transform = `translate(${props.view.x}px, ${props.view.y}px) scale(${props.view.scale})`;

    return (
        <>
            <div
                className="pointer-events-none absolute left-0 top-0 origin-top-left"
                style={{ transform }}
            >
                {props.items.map((item) => {
                    if (
                        item.kind !== "text" &&
                        item.kind !== "sticky" &&
                        item.kind !== "image"
                    ) {
                        // Vectors render in the SVG layer below this one.
                        return null;
                    }
                    if (editor?.itemId === item.id) {
                        // Hide the stored item while its editor is open so the textarea
                        // and its dashed outline do not double up over the committed
                        // rendering. Brand-new drafts have no id and never match here.
                        return null;
                    }
                    const { x, y, width, height } = item.payload;
                    return (
                        <div
                            key={item.id}
                            data-board-item-id={item.id}
                            className="absolute"
                            style={{
                                left: x,
                                top: y,
                                width,
                                height,
                                pointerEvents: interactive ? "auto" : "none",
                                // Select shows a move cursor like cards and SVG items;
                                // eraser keeps the default so no grab affordance appears.
                                cursor:
                                    props.tool === "select"
                                        ? "move"
                                        : undefined,
                            }}
                            onPointerDown={(event) =>
                                props.onItemDown(event, item)
                            }
                            onPointerMove={props.onItemMove}
                            onPointerUp={props.onItemUp}
                            onPointerCancel={props.onItemUp}
                            onDoubleClick={(event) =>
                                props.onItemDoubleClick(event, item)
                            }
                            onContextMenu={(event) =>
                                props.onItemContextMenu(event, item)
                            }
                        >
                            {item.kind === "text" && (
                                <div
                                    style={{
                                        width: "100%",
                                        minHeight: "100%",
                                        color: item.payload.color,
                                        fontSize: item.payload.fontSize,
                                        lineHeight: TEXT_LINE_HEIGHT,
                                        whiteSpace: "pre-wrap",
                                        wordBreak: "break-word",
                                        fontFamily: "inherit",
                                        overflow: TEXT_OVERFLOW,
                                    }}
                                >
                                    {item.payload.text}
                                </div>
                            )}
                            {item.kind === "sticky" && (
                                <div
                                    style={{
                                        width: "100%",
                                        height: "100%",
                                        background: item.payload.color,
                                        color: STICKY_TEXT_COLOR,
                                        padding: STICKY_PADDING,
                                        boxSizing: "border-box",
                                        borderRadius: STICKY_RADIUS,
                                        boxShadow: STICKY_SHADOW,
                                        fontSize: STICKY_FONT_SIZE,
                                        lineHeight: TEXT_LINE_HEIGHT,
                                        whiteSpace: "pre-wrap",
                                        wordBreak: "break-word",
                                        overflow: "hidden",
                                    }}
                                >
                                    {item.payload.text}
                                </div>
                            )}
                            {item.kind === "image" && (
                                <img
                                    src={item.payload.src}
                                    alt={item.payload.alt}
                                    draggable={false}
                                    style={{
                                        width: "100%",
                                        height: "100%",
                                        display: "block",
                                        // Resize handles change the box freely, so images fill the
                                        // box instead of letterboxing inside their own shadow.
                                        objectFit: "fill",
                                        borderRadius: STICKY_RADIUS,
                                        boxShadow: IMAGE_SHADOW,
                                    }}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
            {editor && (
                <div
                    className="pointer-events-none absolute left-0 top-0 origin-top-left"
                    style={{ transform }}
                >
                    <InlineEditor
                        editor={editor}
                        onTextChange={props.onEditorTextChange}
                        onCommit={props.onEditorCommit}
                        onCancel={props.onEditorCancel}
                    />
                </div>
            )}
        </>
    );
}
