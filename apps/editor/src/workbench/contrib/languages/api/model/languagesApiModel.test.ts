/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { resolveLanguagesRoot } from "./languagesApiModel";

const ROOTS = [{ path: "/workspace" }, { path: "/workspace-other" }];

describe("languagesApiModel", () => {
    it("resolves active and explicit open roots", () => {
        expect(resolveLanguagesRoot(undefined, "/workspace", ROOTS)).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(
            resolveLanguagesRoot("/workspace-other", "/workspace", ROOTS),
        ).toEqual({
            ok: true,
            path: "/workspace-other",
        });
        expect(resolveLanguagesRoot(undefined, "/workspace", [])).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(resolveLanguagesRoot("/outside", "/workspace", ROOTS)).toEqual({
            ok: false,
            message: "The requested root is not an open workspace root.",
        });
        expect(resolveLanguagesRoot(undefined, null, ROOTS)).toEqual({
            ok: false,
            message: "Open a workspace first.",
        });
    });

    it("rejects virtual roots and parent traversal", () => {
        expect(
            resolveLanguagesRoot("axon://languages/run", "/workspace", ROOTS),
        ).toEqual({
            ok: false,
            message: "Languages root must be a filesystem path.",
        });
        expect(resolveLanguagesRoot("../outside", "/workspace", ROOTS)).toEqual(
            {
                ok: false,
                message:
                    "Languages paths cannot contain parent directory segments.",
            },
        );
    });
});
