/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Drop zone geometry for tab and explorer file drags.
// Panes keep a generous center target for normal open/move actions and only
// reserve the outer quarter of each side for creating a split.
import { type SplitDirection } from "../../../lib/layout/types";

const EDGE_ZONE_RATIO = 0.25;
const TAB_STRIP_HEIGHT_PX = 36;

export interface PaneDropTarget {
    paneId: string;
    direction: SplitDirection | null;
}

// Edge resolution is geometric instead of DOM-based so the same logic works
// for dnd-kit tab drags and native HTML5 file drags. That keeps split creation
// consistent regardless of which drag source started the gesture.
export const resolvePaneDropDirection = (
    rect: DOMRect,
    clientX: number,
    clientY: number,
    ignoreTabStrip = false,
): SplitDirection | null => {
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    if (relX < 0 || relY < 0 || relX > rect.width || relY > rect.height) {
        return null;
    }
    // Tabs reorder horizontally inside the strip at the top of a pane. Treating
    // that strip as a drop edge makes simple reordering jump into a vertical
    // split, so only the editor body below it participates in edge splits.
    if (ignoreTabStrip && relY <= TAB_STRIP_HEIGHT_PX) return null;
    if (rect.width <= 0 || rect.height <= 0) return null;

    // Compare normalized distances rather than raw pixels so a wide pane does
    // not have a much larger left/right edge zone than a tall pane's top/bottom.
    const ratios: Array<{ direction: SplitDirection; ratio: number }> = [
        { direction: "left", ratio: relX / rect.width },
        { direction: "right", ratio: (rect.width - relX) / rect.width },
        { direction: "up", ratio: relY / rect.height },
        { direction: "down", ratio: (rect.height - relY) / rect.height },
    ];
    const nearest = ratios.reduce((current, candidate) =>
        candidate.ratio < current.ratio ? candidate : current,
    );
    return nearest.ratio <= EDGE_ZONE_RATIO ? nearest.direction : null;
};

// Panes never overlap in the layout tree, so the first containing rect is the
// only valid target. Returning the pane id even when no edge matches lets the
// caller implement center drops (move/open) without a second hit test.
export const findPaneDropTarget = (
    paneElements: ReadonlyMap<string, HTMLDivElement>,
    clientX: number,
    clientY: number,
    ignoreTabStrip = true,
): PaneDropTarget | null => {
    for (const [paneId, element] of paneElements) {
        const rect = element.getBoundingClientRect();
        const isInside =
            clientX >= rect.left &&
            clientX <= rect.right &&
            clientY >= rect.top &&
            clientY <= rect.bottom;
        if (!isInside) continue;
        return {
            paneId,
            direction: resolvePaneDropDirection(
                rect,
                clientX,
                clientY,
                ignoreTabStrip,
            ),
        };
    }
    return null;
};
