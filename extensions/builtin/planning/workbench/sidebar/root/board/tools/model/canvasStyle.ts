/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { PLANNING_BOARD_DEFAULTS } from "@axon-editor/shared/planning/planning";

export interface CanvasStyle {
    color: string;
    width: number;
    filled: boolean;
    stickyColor: string;
}

export interface ColorOption {
    value: string;
    label: string;
}

export interface WidthOption {
    value: number;
    label: string;
}

// Selection outline and focus ring color shared by the overlay, the inline
// text editor, and the style bar so selection reads as one visual language.
export const SELECTION_COLOR = "#3b82f6";

// Ink starts as the theme foreground so the default pen follows light and
// dark mode without rewriting stored strokes when the theme changes.
export const INK_COLORS: ColorOption[] = [
    { value: PLANNING_BOARD_DEFAULTS.inkColor, label: "Ink" },
    { value: "#ef4444", label: "Red" },
    { value: "#f97316", label: "Orange" },
    { value: "#eab308", label: "Yellow" },
    { value: "#22c55e", label: "Green" },
    { value: SELECTION_COLOR, label: "Blue" },
    { value: "#a855f7", label: "Purple" },
];

// Pastel fills keep dark sticky text readable in both themes.
export const STICKY_COLORS: ColorOption[] = [
    { value: PLANNING_BOARD_DEFAULTS.stickyColor, label: "Amber" },
    { value: "#fbcfe8", label: "Pink" },
    { value: "#bfdbfe", label: "Blue" },
    { value: "#bbf7d0", label: "Green" },
    { value: "#fed7aa", label: "Peach" },
    { value: "#ddd6fe", label: "Violet" },
];

// Three pen widths cover sketching, normal notes, and emphasis without
// turning the style bar into a slider. Values double as SVG stroke widths.
export const STROKE_WIDTHS: WidthOption[] = [
    { value: PLANNING_BOARD_DEFAULTS.strokeWidth, label: "Fine" },
    { value: 4, label: "Medium" },
    { value: 8, label: "Bold" },
];

export const DEFAULT_CANVAS_STYLE: CanvasStyle = {
    // First ink color is the theme token, not a fixed hex, so the initial pen
    // stays legible when the appearance switches.
    color: INK_COLORS[0].value,
    width: STROKE_WIDTHS[0].value,
    filled: false,
    stickyColor: STICKY_COLORS[0].value,
};

// Sticky notes always use dark text because their backgrounds are pastel;
// deriving text color per background would add contrast logic for no gain.
export const STICKY_TEXT_COLOR = "#1f2937";
export const TEXT_FONT_SIZE = PLANNING_BOARD_DEFAULTS.fontSize;
export const STICKY_FONT_SIZE = 14;
// Text boxes are fixed-width so wrapping stays predictable while typing and
// the height can grow from measured scrollHeight on commit.
export const TEXT_DEFAULT_WIDTH = PLANNING_BOARD_DEFAULTS.textWidth;
export const TEXT_LINE_HEIGHT = PLANNING_BOARD_DEFAULTS.lineHeight;
export const STICKY_DEFAULT_WIDTH = PLANNING_BOARD_DEFAULTS.stickyWidth;
export const STICKY_DEFAULT_HEIGHT = PLANNING_BOARD_DEFAULTS.stickyHeight;
// Notes and images cannot shrink below this canvas-space size, keeping their
// resize handles reachable at normal zoom.
export const MIN_BOX_SIZE = 24;
// Imported images display at most this wide before the user resizes them;
// tall screenshots still keep their aspect ratio.
export const IMAGE_MAX_DISPLAY_WIDTH = 480;
