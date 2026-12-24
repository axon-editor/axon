/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Pure helpers for the nested editor pane tree.
// The tree decides where panes sit; the layout manager still owns pane tab data
// in a flat array so tab APIs and persistence do not need to understand splits.
// Keeping this module pure makes split geometry testable without rendering
// Monaco or React, which matters because a broken tree silently hides tabs.
import {
    type LayoutNode,
    type Pane,
    type SplitDirection,
    type SplitLayoutNode,
    type SplitOrientation,
} from "../types";

let layoutNodeCounter = 0;

// Pane and split ids are used as React keys and workspace session identities.
// Date.now() alone collides when a split and its pane are created in the same
// millisecond, so the counter and random suffix make every id unique within a
// renderer lifetime without requiring a crypto dependency.
export const createLayoutId = (prefix: string) => {
    layoutNodeCounter += 1;
    return `${prefix}-${Date.now()}-${layoutNodeCounter}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;
};

export const createPaneNode = (paneId: string): LayoutNode => ({
    kind: "pane",
    paneId,
});

// Fallback sizes always stay positive and match the child list so a corrupted
// saved session can still render instead of collapsing a pane to zero width.
// I repair the array instead of rejecting the layout because losing divider
// positions is much less disruptive than losing the user's open tabs.
export const normalizeSplitSizes = (
    sizes: unknown,
    childCount: number,
): number[] => {
    const rawSizes = Array.isArray(sizes) ? sizes : [];
    const normalized = Array.from({ length: childCount }, (_, index) => {
        const value = rawSizes[index];
        return typeof value === "number" && Number.isFinite(value) && value > 0
            ? value
            : 1;
    });
    return normalized;
};

export const createSplitNode = (
    orientation: SplitOrientation,
    children: LayoutNode[],
    sizes?: number[],
): SplitLayoutNode => ({
    kind: "split",
    id: createLayoutId("split"),
    orientation,
    children,
    sizes: normalizeSplitSizes(sizes, children.length),
});

// Visual pane order is the source of truth for keyboard focus wrapping, active
// pane fallback after close, and tab moves to the next pane. Deriving it from
// the tree avoids keeping a second order list that can drift out of sync.
export const flattenPaneIds = (node: LayoutNode): string[] => {
    if (node.kind === "pane") return [node.paneId];
    return node.children.flatMap(flattenPaneIds);
};

export const createFlatTree = (
    paneIds: string[],
    orientation: SplitOrientation,
): LayoutNode => {
    const children = paneIds.map(createPaneNode);
    if (children.length <= 1) {
        // Layouts always keep at least one pane, including the empty workspace
        // fallback, so the manager never has to render an undefined root node.
        return children[0] ?? createPaneNode("");
    }
    return createSplitNode(orientation, children);
};

// Direction is expressed from the user's point of view: dropping on the right
// edge means the new pane belongs after the target, while left places it before.
// Horizontal and vertical splits share this mapping so toolbar menus, tab
// context actions, and edge drops all place panes the same way.
const getSplitPlacement = (direction: SplitDirection) => ({
    orientation: (direction === "left" || direction === "right"
        ? "horizontal"
        : "vertical") as SplitOrientation,
    insertAfter: direction === "right" || direction === "down",
});

const insertPaneIntoNode = (
    node: LayoutNode,
    targetPaneId: string,
    direction: SplitDirection,
    newPaneId: string,
): { node: LayoutNode; changed: boolean } => {
    const { orientation, insertAfter } = getSplitPlacement(direction);

    if (node.kind === "pane") {
        if (node.paneId !== targetPaneId) return { node, changed: false };
        const newLeaf = createPaneNode(newPaneId);
        // A leaf is replaced by the smallest split that can express the new
        // relationship. Existing siblings above this leaf are intentionally left
        // untouched so a right split inside a column does not rotate the column.
        return {
            node: createSplitNode(
                orientation,
                insertAfter ? [node, newLeaf] : [newLeaf, node],
            ),
            changed: true,
        };
    }

    // When the target pane already lives directly inside a split with the same
    // orientation, insert beside it there. Wrapping it in another split would
    // grow the tree without changing the visual geometry and would make divider
    // resizing affect a narrower region than the user expects.
    const directChildIndex = node.children.findIndex(
        (child) =>
            child.kind === "pane" &&
            child.paneId === targetPaneId &&
            node.orientation === orientation,
    );
    if (directChildIndex >= 0) {
        const sizes = normalizeSplitSizes(node.sizes, node.children.length);
        const children = [...node.children];
        const nextSizes = [...sizes];
        const weight = sizes[directChildIndex] ?? 1;
        const insertIndex = insertAfter
            ? directChildIndex + 1
            : directChildIndex;
        children.splice(insertIndex, 0, createPaneNode(newPaneId));
        // Split the target pane's existing weight instead of giving the new pane a
        // fresh unit weight. That preserves the other panes' proportions and makes
        // the new split feel like it opened out of the target pane.
        nextSizes.splice(directChildIndex, 1, weight / 2, weight / 2);
        return {
            node: {
                ...node,
                children,
                sizes: normalizeSplitSizes(nextSizes, children.length),
            },
            changed: true,
        };
    }

    let changed = false;
    const children = node.children.map((child) => {
        // Only one branch can contain the target pane id. Skipping later branches
        // keeps the operation O(tree) while preserving object identity elsewhere.
        if (changed) return child;
        const result = insertPaneIntoNode(
            child,
            targetPaneId,
            direction,
            newPaneId,
        );
        if (result.changed) changed = true;
        return result.node;
    });

    return changed
        ? {
              node: {
                  ...node,
                  children,
                  sizes: normalizeSplitSizes(node.sizes, children.length),
              },
              changed: true,
          }
        : { node, changed: false };
};

// The changed flag lets the caller avoid appending the new Pane to the flat
// list when its target pane id came from a stale drag event. Without this guard
// a dropped tab could create an orphaned pane that never appears on screen.
export const insertPaneIntoTree = (
    root: LayoutNode,
    targetPaneId: string,
    direction: SplitDirection,
    newPaneId: string,
): { root: LayoutNode; changed: boolean } => {
    const result = insertPaneIntoNode(root, targetPaneId, direction, newPaneId);
    return { root: result.node, changed: result.changed };
};

const removePaneFromNode = (
    node: LayoutNode,
    paneId: string,
): LayoutNode | null => {
    if (node.kind === "pane") return node.paneId === paneId ? null : node;

    const sizes = normalizeSplitSizes(node.sizes, node.children.length);
    const nextChildren: LayoutNode[] = [];
    const nextSizes: number[] = [];
    node.children.forEach((child, index) => {
        const result = removePaneFromNode(child, paneId);
        if (!result) return;
        nextChildren.push(result);
        // Carry the original child weight with the surviving branch so removing
        // one pane does not silently equalize all of its neighbors.
        nextSizes.push(sizes[index] ?? 1);
    });

    if (nextChildren.length === 0) return null;
    // A split with one surviving branch adds no layout value and would leave a
    // divider attached to nothing, so collapse it into its only child.
    if (nextChildren.length === 1) return nextChildren[0];
    return {
        ...node,
        children: nextChildren,
        sizes: normalizeSplitSizes(nextSizes, nextChildren.length),
    };
};

// Returning null tells closePane that the whole root disappeared, which only
// happens for the last pane and is handled separately by resetting that pane.
export const removePaneFromTree = (
    root: LayoutNode,
    paneId: string,
): LayoutNode | null => removePaneFromNode(root, paneId);

export const updateSplitSizesInTree = (
    node: LayoutNode,
    splitId: string,
    sizes: number[],
): { node: LayoutNode; changed: boolean } => {
    if (node.kind === "pane") return { node, changed: false };

    if (node.id === splitId) {
        const normalized = normalizeSplitSizes(sizes, node.children.length);
        // Divider commits can arrive after a layout change without actual size
        // movement. Returning unchanged keeps React from re-rendering every pane
        // and asking Monaco to lay out for a no-op.
        const unchanged =
            normalized.length === node.sizes.length &&
            normalized.every((value, index) => value === node.sizes[index]);
        if (unchanged) return { node, changed: false };
        return { node: { ...node, sizes: normalized }, changed: true };
    }

    let changed = false;
    const children = node.children.map((child) => {
        if (changed) return child;
        const result = updateSplitSizesInTree(child, splitId, sizes);
        if (result.changed) changed = true;
        return result.node;
    });
    return changed
        ? { node: { ...node, children }, changed: true }
        : { node, changed: false };
};

export const orderPanesByTree = (panes: Pane[], root: LayoutNode): Pane[] => {
    const paneById = new Map(panes.map((pane) => [pane.id, pane]));
    const ordered = flattenPaneIds(root)
        .map((paneId) => paneById.get(paneId))
        .filter((pane): pane is Pane => Boolean(pane));
    const orderedIds = new Set(ordered.map((pane) => pane.id));
    // Keeping orphaned panes at the end prevents a stale tree from hiding tabs
    // while the layout manager repairs the structure on the next split or close.
    // Callers that care about exact coverage validate the tree before ordering.
    const leftovers = panes.filter((pane) => !orderedIds.has(pane.id));
    return [...ordered, ...leftovers];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

// Saved sessions can outlive tree changes or contain broken references from an
// interrupted write, so sanitize the whole shape instead of casting it. A bad
// leaf is dropped instead of throwing because restore still needs to preserve
// every valid tab in the remaining panes.
export const sanitizeLayoutNode = (
    raw: unknown,
    validPaneIds: ReadonlySet<string>,
    seenPaneIds = new Set<string>(),
): LayoutNode | null => {
    if (!isRecord(raw)) return null;

    if (raw.kind === "pane" && typeof raw.paneId === "string") {
        // Duplicate leaves for the same pane would render the same DOM id and
        // duplicate tab input. Only the first occurrence wins.
        if (!validPaneIds.has(raw.paneId) || seenPaneIds.has(raw.paneId)) {
            return null;
        }
        seenPaneIds.add(raw.paneId);
        return createPaneNode(raw.paneId);
    }

    if (
        raw.kind !== "split" ||
        (raw.orientation !== "horizontal" && raw.orientation !== "vertical") ||
        !Array.isArray(raw.children)
    ) {
        return null;
    }

    const rawSizes = Array.isArray(raw.sizes) ? raw.sizes : [];
    const keptChildren: LayoutNode[] = [];
    const keptSizes: number[] = [];
    raw.children.forEach((child, index) => {
        const sanitizedChild = sanitizeLayoutNode(
            child,
            validPaneIds,
            seenPaneIds,
        );
        if (!sanitizedChild) return;
        keptChildren.push(sanitizedChild);
        // Sizes are read by the original index because dropped children shift the
        // kept list. Reading from keptSizes.length would pair the wrong weights
        // after the first removed branch.
        keptSizes.push(rawSizes[index] as number);
    });

    if (keptChildren.length === 0) return null;
    // Collapsing one-child splits keeps the rendered tree equivalent to the
    // geometry users saw before the damaged branch was removed.
    if (keptChildren.length === 1) return keptChildren[0];
    return {
        kind: "split",
        id: typeof raw.id === "string" ? raw.id : createLayoutId("split"),
        orientation: raw.orientation,
        children: keptChildren,
        sizes: normalizeSplitSizes(keptSizes, keptChildren.length),
    };
};
