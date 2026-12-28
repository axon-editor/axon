/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { resolveGitFilePath, resolveGitRoot } from "./gitApiModel";

const ROOTS = [{ path: "/workspace" }, { path: "/workspace-other" }];

describe("gitApiModel", () => {
    it("resolves the active root and explicit open roots", () => {
        expect(resolveGitRoot(undefined, "/workspace", ROOTS)).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(resolveGitRoot("/workspace-other", "/workspace", ROOTS)).toEqual(
            { ok: true, path: "/workspace-other" },
        );
        expect(resolveGitRoot(".", "/workspace", ROOTS)).toEqual({
            ok: false,
            message: "The requested root is not an open workspace root.",
        });
        expect(resolveGitRoot("/outside", "/workspace", ROOTS)).toEqual({
            ok: false,
            message: "The requested root is not an open workspace root.",
        });
        expect(resolveGitRoot(undefined, null, ROOTS)).toEqual({
            ok: false,
            message: "Open a workspace first.",
        });
    });

    it("rejects virtual paths and parent traversal", () => {
        expect(
            resolveGitRoot("axon://git/graph", "/workspace", ROOTS),
        ).toEqual({
            ok: false,
            message: "Git root must be a filesystem path.",
        });
        expect(resolveGitRoot("../outside", "/workspace", ROOTS)).toEqual({
            ok: false,
            message: "Git paths cannot contain parent directory segments.",
        });
        expect(
            resolveGitFilePath("../outside.ts", "/workspace", ROOTS),
        ).toEqual({
            ok: false,
            message: "Git paths cannot contain parent directory segments.",
        });
        expect(
            resolveGitFilePath("axon://git/graph", "/workspace", ROOTS),
        ).toEqual({
            ok: false,
            message: "Git paths must be filesystem paths.",
        });
    });

    it("resolves relative file paths against the active workspace root", () => {
        expect(
            resolveGitFilePath("src/app.ts", "/workspace", ROOTS),
        ).toEqual({
            ok: true,
            path: "/workspace/src/app.ts",
        });
        expect(
            resolveGitFilePath("/workspace-other/app.ts", "/workspace", ROOTS),
        ).toEqual({
            ok: true,
            path: "/workspace-other/app.ts",
        });
        expect(
            resolveGitFilePath("/outside/app.ts", "/workspace", ROOTS),
        ).toEqual({
            ok: false,
            message: "Path is outside the approved workspaces.",
        });
        expect(resolveGitFilePath("src/app.ts", null, ROOTS)).toEqual({
            ok: false,
            message: "Open a workspace first.",
        });
    });

    it("falls back to the active root before workspaceRoots hydrates", () => {
        expect(resolveGitRoot(undefined, "/workspace", [])).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(resolveGitFilePath("src/app.ts", "/workspace", [])).toEqual({
            ok: true,
            path: "/workspace/src/app.ts",
        });
    });
});
