/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { getExpandedAncestorPaths } from "../model/treePath";

describe("tree path expansion", () => {
    it("returns only the parent folders between the root and a file", () => {
        expect(
            getExpandedAncestorPaths(
                "/workspace/src/components/App.tsx",
                "/workspace",
            ),
        ).toEqual(["/workspace/src", "/workspace/src/components"]);
    });

    it("ignores targets outside the root and root targets", () => {
        expect(
            getExpandedAncestorPaths("/other/src/App.tsx", "/workspace"),
        ).toEqual([]);
        expect(getExpandedAncestorPaths("/workspace", "/workspace")).toEqual([]);
    });

    it("handles Windows separators and trailing slashes", () => {
        expect(
            getExpandedAncestorPaths(
                "C:\\workspace\\src\\App.tsx",
                "C:\\workspace\\",
            ),
        ).toEqual(["C:/workspace/src"]);
    });
});
