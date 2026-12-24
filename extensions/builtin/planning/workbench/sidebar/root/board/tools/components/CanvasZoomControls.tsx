/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ZoomIn, ZoomOut } from "lucide-react";

const PERCENT_FACTOR = 100;

interface Props {
    scale: number;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onReset: () => void;
}

// Floating zoom HUD in the bottom corner. The percentage doubles as the
// reset button, matching how other canvas tools collapse fit-to-view there.
export default function CanvasZoomControls(props: Props) {
    // Scale is fractional; rounding only happens for display so repeated zoom
    // steps never accumulate display rounding into the actual view transform.
    const percent = Math.round(props.scale * PERCENT_FACTOR);
    return (
        <div
            className="axon-popup-surface absolute bottom-3 right-3 z-10 flex items-center gap-0.5 rounded border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] p-1 shadow-lg"
            onPointerDown={(event) => event.stopPropagation()}
        >
            <button
                type="button"
                title="Zoom out"
                aria-label="Zoom out"
                onClick={props.onZoomOut}
                className="rounded p-1 opacity-60 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
            >
                <ZoomOut size={12} />
            </button>
            <button
                type="button"
                title="Reset view"
                aria-label="Reset view"
                onClick={props.onReset}
                className="min-w-[38px] rounded px-1 py-0.5 text-center text-[10px] tabular-nums opacity-60 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
            >
                {percent}%
            </button>
            <button
                type="button"
                title="Zoom in"
                aria-label="Zoom in"
                onClick={props.onZoomIn}
                className="rounded p-1 opacity-60 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
            >
                <ZoomIn size={12} />
            </button>
        </div>
    );
}
