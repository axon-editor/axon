/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { resolveTasksRoot } from "./tasksApiModel";

const ROOTS = [{ path: "/workspace" }, { path: "/workspace-other" }];

describe("tasksApiModel", () => {
    it("resolves active and explicit open roots", () => {
        expect(resolveTasksRoot(undefined, "/workspace", ROOTS)).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(
            resolveTasksRoot("/workspace-other", "/workspace", ROOTS),
        ).toEqual({
            ok: true,
            path: "/workspace-other",
        });
        expect(resolveTasksRoot(undefined, "/workspace", [])).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(resolveTasksRoot("/outside", "/workspace", ROOTS)).toEqual({
            ok: false,
            message: "The requested root is not an open workspace root.",
        });
        expect(resolveTasksRoot(undefined, null, ROOTS)).toEqual({
            ok: false,
            message: "Open a workspace first.",
        });
    });

    it("rejects virtual paths and parent traversal", () => {
        expect(
            resolveTasksRoot("axon://tasks/run", "/workspace", ROOTS),
        ).toEqual({
            ok: false,
            message: "Task root must be a filesystem path.",
        });
        expect(resolveTasksRoot("../outside", "/workspace", ROOTS)).toEqual({
            ok: false,
            message: "Task paths cannot contain parent directory segments.",
        });
    });
});
