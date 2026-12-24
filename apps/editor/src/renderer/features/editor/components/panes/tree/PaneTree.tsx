/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Recursive renderer for the nested editor pane tree.
// Each split owns its divider sizes locally while a drag is in flight so
// Monaco panes keep their exact width until the drag ends, then the final
// weights are committed back into the persisted layout tree.
import { Fragment, useRef, useState, type ReactNode } from "react";
import PaneDivider from "../PaneDivider";
import { normalizeSplitSizes } from "../../../lib/layout/tree/layoutTree";
import { type LayoutNode } from "../../../lib/layout/types";

const MIN_PANE_SIZE_PX = 160;

interface PaneTreeProps {
    node: LayoutNode;
    renderPane: (paneId: string) => ReactNode;
    onResizeSplit: (splitId: string, sizes: number[]) => void;
}

interface SplitNodeProps extends PaneTreeProps {
    node: Extract<LayoutNode, { kind: "split" }>;
}

const SplitNode = ({ node, renderPane, onResizeSplit }: SplitNodeProps) => {
    const isHorizontal = node.orientation === "horizontal";
    const persistedSizes = normalizeSplitSizes(
        node.sizes,
        node.children.length,
    );
    const [dragSizes, setDragSizes] = useState<number[] | null>(null);
    const dragSizesRef = useRef<number[] | null>(null);
    const childRefs = useRef<Array<HTMLDivElement | null>>([]);
    // The persisted layout is the resting state. While the pointer is moving,
    // dragSizes drives only this split so the whole workbench does not need a
    // React update for every animation frame.
    const activeSizes = dragSizes ?? persistedSizes;

    const handleResize = (index: number, delta: number) => {
        const leftElement = childRefs.current[index];
        const rightElement = childRefs.current[index + 1];
        if (!leftElement || !rightElement) return;

        const leftPixels = isHorizontal
            ? leftElement.getBoundingClientRect().width
            : leftElement.getBoundingClientRect().height;
        const rightPixels = isHorizontal
            ? rightElement.getBoundingClientRect().width
            : rightElement.getBoundingClientRect().height;
        // Prevent a divider drag from collapsing a pane to an unusable sliver.
        // The same minimum applies to keyboard nudges so arrow keys cannot walk a
        // pane below the size a divider drag respects.
        if (
            leftPixels + delta < MIN_PANE_SIZE_PX ||
            rightPixels - delta < MIN_PANE_SIZE_PX
        ) {
            return;
        }

        const current =
            dragSizesRef.current ??
            normalizeSplitSizes(node.sizes, node.children.length);
        const leftWeight = current[index] ?? 1;
        const rightWeight = current[index + 1] ?? 1;
        // Convert pixels to flex weights using the adjacent panes' current sum.
        // Using the whole split sum would make one divider move depend on panes
        // that share the container but should not change during this drag.
        const weightPerPixel =
            (leftWeight + rightWeight) / (leftPixels + rightPixels);
        const nextSizes = [...current];
        nextSizes[index] = leftWeight + delta * weightPerPixel;
        nextSizes[index + 1] = rightWeight - delta * weightPerPixel;
        // Update the ref before React state because pointer up can fire in the same
        // tick as the last animation-frame flush and needs the newest weights.
        dragSizesRef.current = nextSizes;
        setDragSizes(nextSizes);
    };

    const commitSizes = () => {
        const pendingSizes = dragSizesRef.current;
        if (!pendingSizes) return;
        dragSizesRef.current = null;
        setDragSizes(null);
        // Commit once at the end of the gesture. Writing every intermediate frame
        // back into the app layout would re-render sidebars and toolbars while the
        // user is only watching the editor divider move.
        onResizeSplit(node.id, pendingSizes);
    };

    const equalizeSizes = () => {
        const nextSizes = node.children.map(() => 1);
        dragSizesRef.current = null;
        setDragSizes(null);
        // Equal weights are the clearest reset target for a double click. Pixel
        // equality is not needed because the current container may be resized.
        onResizeSplit(node.id, nextSizes);
    };

    return (
        <div
            className={`flex min-h-0 min-w-0 flex-1 overflow-hidden ${
                isHorizontal ? "flex-row" : "flex-col"
            }`}
        >
            {node.children.map((child, index) => (
                <Fragment key={child.kind === "pane" ? child.paneId : child.id}>
                    <div
                        ref={(element) => {
                            childRefs.current[index] = element;
                        }}
                        className="flex min-h-0 min-w-0 basis-0 overflow-hidden"
                        style={{ flexGrow: activeSizes[index] ?? 1 }}
                    >
                        <PaneTree
                            node={child}
                            renderPane={renderPane}
                            onResizeSplit={onResizeSplit}
                        />
                    </div>
                    {index < node.children.length - 1 && (
                        <PaneDivider
                            direction={isHorizontal ? "horizontal" : "vertical"}
                            onResize={(delta) => handleResize(index, delta)}
                            onResizeEnd={commitSizes}
                            onEqualize={equalizeSizes}
                        />
                    )}
                </Fragment>
            ))}
        </div>
    );
};

const PaneTree = ({ node, renderPane, onResizeSplit }: PaneTreeProps) => {
    if (node.kind === "pane") return <>{renderPane(node.paneId)}</>;
    return (
        <SplitNode
            node={node}
            renderPane={renderPane}
            onResizeSplit={onResizeSplit}
        />
    );
};

export default PaneTree;
