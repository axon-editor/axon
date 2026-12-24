/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Translucent half-pane preview shown while a tab or file is dragged toward an
// edge split target. It never receives pointer events so the drag stays owned
// by the active drag source.
import { type SplitDirection } from "../../../lib/layout/types";

// The preview covers the half where the new pane will appear, not the whole
// target pane. That lets the user see the resulting split orientation before
// releasing the pointer and distinguishes it from a center drop.
const DIRECTION_CLASS: Record<SplitDirection, string> = {
    left: "inset-y-0 left-0 w-1/2",
    right: "inset-y-0 right-0 w-1/2",
    up: "inset-x-0 top-0 h-1/2",
    down: "inset-x-0 bottom-0 h-1/2",
};

interface Props {
    direction: SplitDirection | null;
}

const PaneDropPreview = ({ direction }: Props) => {
    // Null covers both center drops and idle drags, so callers can pass the
    // active direction without branching around the component themselves.
    if (!direction) return null;
    return (
        <div
            aria-hidden="true"
            className={`axon-pane-drop-preview pointer-events-none absolute z-30 ${DIRECTION_CLASS[direction]}`}
        />
    );
};

export default PaneDropPreview;
