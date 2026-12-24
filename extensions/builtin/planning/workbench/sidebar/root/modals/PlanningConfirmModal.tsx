/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { MouseEvent } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle } from "lucide-react";

interface Props {
    heading: string;
    description: string;
    confirmLabel: string;
    onCancel: () => void;
    onConfirm: () => void;
}

// Shared destructive confirmation shell for planning cards and canvas items.
// Portalling to the body keeps the overlay above the fullscreen board and the
// detail drawer no matter which surface mounted it.
const PlanningConfirmModal = ({
    heading,
    description,
    confirmLabel,
    onCancel,
    onConfirm,
}: Props) => {
    const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
        if (event.target === event.currentTarget) onCancel();
    };

    return createPortal(
        <div
            className="axon-modal-overlay fixed inset-0 z-[120] flex items-center justify-center px-4"
            onPointerDown={(event) => event.stopPropagation()}
            onPointerUp={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            onMouseDown={(event) => {
                event.stopPropagation();
                handleBackdropMouseDown(event);
            }}
            style={{ pointerEvents: "auto", WebkitAppRegion: "no-drag" } as any}
        >
            <div
                className="axon-modal-panel pointer-events-auto relative w-full max-w-[clamp(24rem,27vw,30rem)] rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] p-5"
                style={{ WebkitAppRegion: "no-drag" } as any}
            >
                <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-[#2a1720] text-[#ff8f8f]">
                        <AlertTriangle size={17} />
                    </div>
                    <div className="min-w-0">
                        <div className="text-[14px] font-semibold">
                            {heading}
                        </div>
                        <p className="mt-2 text-[12px] leading-5 opacity-65">
                            {description}
                        </p>
                    </div>
                </div>
                <div className="mt-5 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="h-8 rounded-md px-3 text-[12px] opacity-65 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        className="h-8 rounded-md border border-[#5c2a33] bg-[#2a1720] px-3 text-[12px] text-[#ffb1b1] transition-colors hover:border-[#ff8f8f]"
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default PlanningConfirmModal;
