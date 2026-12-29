/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { resolveTestingRoot } from "./testingApiModel";

const ROOTS = [{ path: "/workspace" }, { path: "/workspace-other" }];

describe("testingApiModel", () => {
    it("resolves active and explicit open roots", () => {
        expect(resolveTestingRoot(undefined, "/workspace", ROOTS)).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(
            resolveTestingRoot("/workspace-other", "/workspace", ROOTS),
        ).toEqual({
            ok: true,
            path: "/workspace-other",
        });
        expect(resolveTestingRoot(undefined, "/workspace", [])).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(resolveTestingRoot("/outside", "/workspace", ROOTS)).toEqual({
            ok: false,
            message: "The requested root is not an open workspace root.",
        });
        expect(resolveTestingRoot(undefined, null, ROOTS)).toEqual({
            ok: false,
            message: "Open a workspace first.",
        });
    });

    it("rejects virtual paths and parent traversal", () => {
        expect(
            resolveTestingRoot("axon://testing/run", "/workspace", ROOTS),
        ).toEqual({
            ok: false,
            message: "Testing root must be a filesystem path.",
        });
        expect(resolveTestingRoot("../outside", "/workspace", ROOTS)).toEqual({
            ok: false,
            message: "Testing paths cannot contain parent directory segments.",
        });
    });
});
