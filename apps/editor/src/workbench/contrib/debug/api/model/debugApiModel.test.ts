/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { resolveDebugPath, resolveDebugRoot } from "./debugApiModel";

const ROOTS = [{ path: "/workspace" }, { path: "/workspace-other" }];

describe("debugApiModel", () => {
    it("resolves active and explicit open roots", () => {
        expect(resolveDebugRoot(undefined, "/workspace", ROOTS)).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(resolveDebugRoot("/workspace-other", "/workspace", ROOTS)).toEqual(
            {
                ok: true,
                path: "/workspace-other",
            },
        );
        expect(resolveDebugRoot(undefined, "/workspace", [])).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(resolveDebugRoot("/outside", "/workspace", ROOTS)).toEqual({
            ok: false,
            message: "The requested root is not an open workspace root.",
        });
        expect(resolveDebugRoot(undefined, null, ROOTS)).toEqual({
            ok: false,
            message: "Open a workspace first.",
        });
    });

    it("rejects virtual roots and parent traversal", () => {
        expect(resolveDebugRoot("axon://debug/run", "/workspace", ROOTS)).toEqual(
            {
                ok: false,
                message: "Debug root must be a filesystem path.",
            },
        );
        expect(resolveDebugRoot("../outside", "/workspace", ROOTS)).toEqual({
            ok: false,
            message: "Debug paths cannot contain parent directory segments.",
        });
    });

    it("resolves program and cwd inside the selected root", () => {
        expect(
            resolveDebugPath("src/index.ts", "/workspace", "Debug program"),
        ).toEqual({
            ok: true,
            path: "/workspace/src/index.ts",
        });
        expect(
            resolveDebugPath(
                "/workspace/src/index.ts",
                "/workspace",
                "Debug program",
            ),
        ).toEqual({
            ok: true,
            path: "/workspace/src/index.ts",
        });
        expect(
            resolveDebugPath("/workspace-other/index.ts", "/workspace", "Debug program"),
        ).toEqual({
            ok: false,
            message: "Debug program must stay inside the selected workspace root.",
        });
        expect(resolveDebugPath("../secret.ts", "/workspace", "Debug program")).toEqual(
            {
                ok: false,
                message: "Debug program cannot contain parent directory segments.",
            },
        );
        expect(resolveDebugPath("axon://debug/file", "/workspace", "Debug cwd")).toEqual(
            {
                ok: false,
                message: "Debug cwd must be a filesystem path.",
            },
        );
        expect(resolveDebugPath("", "/workspace", "Debug cwd")).toEqual({
            ok: false,
            message: "Debug cwd is required.",
        });
    });
});
