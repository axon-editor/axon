/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    findPaneDropTarget,
    resolvePaneDropDirection,
} from "../../components/panes/drop/paneDropTarget";

const createRect = (): DOMRect =>
    ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 400,
        bottom: 300,
        width: 400,
        height: 300,
        toJSON: () => ({}),
    }) as DOMRect;

describe("pane drop targets", () => {
    it("resolves each edge to its split direction and leaves the center open", () => {
        const rect = createRect();

        expect(resolvePaneDropDirection(rect, 20, 150)).toBe("left");
        expect(resolvePaneDropDirection(rect, 380, 150)).toBe("right");
        expect(resolvePaneDropDirection(rect, 200, 20)).toBe("up");
        expect(resolvePaneDropDirection(rect, 200, 280)).toBe("down");
        expect(resolvePaneDropDirection(rect, 200, 150)).toBeNull();
    });

    it("ignores the tab strip so tab reordering is not treated as a vertical split", () => {
        const rect = createRect();

        expect(resolvePaneDropDirection(rect, 200, 18, true)).toBeNull();
        expect(resolvePaneDropDirection(rect, 200, 180, true)).toBeNull();
        expect(resolvePaneDropDirection(rect, 20, 180, true)).toBe("left");
    });

    it("finds the containing pane even when the drop is in its center", () => {
        const element = document.createElement("div");
        element.getBoundingClientRect = createRect;
        const targets = findPaneDropTarget(
            new Map([["pane-a", element]]),
            200,
            150,
        );

        expect(targets).toEqual({ paneId: "pane-a", direction: null });
    });
});
