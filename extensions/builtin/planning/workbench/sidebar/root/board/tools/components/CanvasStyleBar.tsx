/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Square } from "lucide-react";
import {
    INK_COLORS,
    SELECTION_COLOR,
    STICKY_COLORS,
    STROKE_WIDTHS,
} from "../model/canvasStyle";

// Swatches are compact so the pill fits above the canvas on narrow sidebars;
// the ring around the active color comes from an outer box-shadow instead of
// a border, which would also change the swatch's painted size.
const SWATCH_SIZE_PX = 14;
const WIDTH_LINE_WIDTH_PX = 14;
const ACTIVE_RING_SHADOW = `0 0 0 2px var(--axon-panel-background), 0 0 0 3.5px ${SELECTION_COLOR}`;

interface Props {
    palette: "ink" | "sticky";
    color: string;
    width: number;
    filled: boolean;
    showWidth: boolean;
    showFill: boolean;
    onColor: (color: string) => void;
    onWidth: (width: number) => void;
    onFill: (filled: boolean) => void;
}

// Style pill sitting under the toolbar. It shows the active tool's palette
// when nothing is selected, and edits the selected item's payload directly
// when one is, so restyling a drawn shape is one click instead of redrawing.
export default function CanvasStyleBar(props: Props) {
    // The sticky palette passes pastel note colors; every other tool uses ink.
    // Theme-token inks and sticky pastels are intentionally separate lists.
    const colors = props.palette === "sticky" ? STICKY_COLORS : INK_COLORS;
    return (
        <div
            className="axon-popup-surface absolute left-3 top-12 z-10 flex items-center gap-1.5 rounded border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] px-2 py-1.5 shadow-lg"
            onPointerDown={(event) => event.stopPropagation()}
        >
            {colors.map((option) => {
                // Theme ink is stored as the literal var(...) string, so equality
                // works for selection highlighting without resolving computed styles.
                const selected = option.value === props.color;
                return (
                    <button
                        key={option.value}
                        type="button"
                        title={option.label}
                        aria-label={option.label}
                        aria-pressed={selected}
                        onClick={() => props.onColor(option.value)}
                        className="rounded-full border border-black/10 transition-transform hover:scale-110"
                        style={{
                            width: SWATCH_SIZE_PX,
                            height: SWATCH_SIZE_PX,
                            backgroundColor: option.value,
                            boxShadow: selected
                                ? ACTIVE_RING_SHADOW
                                : undefined,
                        }}
                    />
                );
            })}
            {props.showWidth && (
                <>
                    <span className="mx-0.5 h-4 w-px bg-[var(--axon-panel-border)]" />
                    {STROKE_WIDTHS.map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            title={option.label}
                            aria-label={`${option.label} stroke`}
                            aria-pressed={props.width === option.value}
                            onClick={() => props.onWidth(option.value)}
                            className={`flex h-5 w-5 items-center justify-center rounded hover:bg-[var(--axon-panel-overlay-hover)] ${
                                props.width === option.value
                                    ? "opacity-100"
                                    : "opacity-50"
                            }`}
                        >
                            <span
                                className="block rounded-full bg-current"
                                style={{
                                    width: WIDTH_LINE_WIDTH_PX,
                                    // Height mirrors the numeric stroke width, so the swatch
                                    // previews the real line weight instead of an icon.
                                    height: option.value,
                                }}
                            />
                        </button>
                    ))}
                </>
            )}
            {props.showFill && (
                <button
                    type="button"
                    title={props.filled ? "Filled shapes" : "Outline shapes"}
                    aria-label="Toggle shape fill"
                    aria-pressed={props.filled}
                    onClick={() => props.onFill(!props.filled)}
                    className={`ml-0.5 flex h-5 w-5 items-center justify-center rounded hover:bg-[var(--axon-panel-overlay-hover)] ${
                        props.filled ? "opacity-100" : "opacity-50"
                    }`}
                >
                    <Square
                        size={12}
                        fill={props.filled ? "currentColor" : "none"}
                    />
                </button>
            )}
        </div>
    );
}
