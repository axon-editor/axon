/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    buildWorkspaceRootInfos,
    buildWorkspaceRootInputs,
    findWorkspaceRootForPath,
    getActiveWorkspaceRootInfo,
    isPathInsideWorkspaceRoot,
    normalizeFolderChangeEvent,
    resolveWorkspacePath,
    resolveWorkspaceRootRequest,
    workspaceRelativePath,
    type WorkspaceRootInput,
} from "./workspaceApiModel";

const ROOTS: WorkspaceRootInput[] = [
    { id: "/workspace", name: "workspace", path: "/workspace", trusted: true },
    {
        id: "/workspace/packages/app",
        name: "app",
        path: "/workspace/packages/app",
        trusted: false,
    },
];

describe("workspaceApiModel", () => {
    it("builds root info with active flags and synthesizes startup roots", () => {
        const inputs = buildWorkspaceRootInputs(ROOTS, "/workspace", true);
        const infos = buildWorkspaceRootInfos(
            inputs,
            "/workspace/packages/app",
            "/workspace/packages/app",
        );
        expect(infos).toEqual([
            {
                id: "/workspace",
                name: "workspace",
                path: "/workspace",
                trusted: true,
                active: false,
            },
            {
                id: "/workspace/packages/app",
                name: "app",
                path: "/workspace/packages/app",
                trusted: false,
                active: true,
            },
        ]);
        expect(
            getActiveWorkspaceRootInfo(
                infos,
                "/workspace/packages/app",
                null,
            )?.path,
        ).toBe("/workspace/packages/app");

        const startup = buildWorkspaceRootInputs([], "/workspace", true);
        expect(startup).toEqual([
            {
                id: "/workspace",
                name: "workspace",
                path: "/workspace",
                trusted: true,
            },
        ]);
        expect(buildWorkspaceRootInputs([], null, false)).toEqual([]);
    });

    it("resolves relative and absolute paths against the active root", () => {
        const active = buildWorkspaceRootInfos(ROOTS, null, "/workspace")[0];
        expect(resolveWorkspacePath("src/app.ts", active)).toEqual({
            ok: true,
            path: "/workspace/src/app.ts",
        });
        expect(resolveWorkspacePath("/workspace/src/app.ts", active)).toEqual({
            ok: true,
            path: "/workspace/src/app.ts",
        });
        expect(resolveWorkspacePath(undefined, active)).toEqual({
            ok: true,
            path: "/workspace",
        });
        expect(resolveWorkspacePath("axon://workbench/problems", active)).toEqual({
            ok: false,
            message: "Workspace paths must be filesystem paths.",
        });
        expect(resolveWorkspacePath("../outside.ts", active)).toEqual({
            ok: false,
            message:
                "Workspace paths cannot contain parent directory segments.",
        });
        expect(resolveWorkspacePath("src/app.ts", null)).toEqual({
            ok: false,
            message: "Open a workspace first.",
        });
    });

    it("picks the longest nested root and computes workspace-relative paths", () => {
        const nested = findWorkspaceRootForPath(
            "/workspace/packages/app/src/index.ts",
            ROOTS,
        );
        expect(nested?.path).toBe("/workspace/packages/app");
        expect(
            findWorkspaceRootForPath("/workspace/other/file.ts", ROOTS)?.path,
        ).toBe("/workspace");
        expect(findWorkspaceRootForPath("/outside/file.ts", ROOTS)).toBeNull();
        expect(
            isPathInsideWorkspaceRoot(
                "/workspace/src/app.ts",
                "/workspace",
            ),
        ).toBe(true);
        expect(
            isPathInsideWorkspaceRoot(
                "/workspace-other/src/app.ts",
                "/workspace",
            ),
        ).toBe(false);
        expect(
            workspaceRelativePath(
                "/workspace/packages/app/src/index.ts",
                "/workspace/packages/app",
            ),
        ).toBe("src/index.ts");
    });

    it("requires search and index roots to be open workspace roots", () => {
        const infos = buildWorkspaceRootInfos(ROOTS, null, "/workspace");
        const active = infos[0];
        expect(
            resolveWorkspaceRootRequest("/workspace/packages/app", active, ROOTS),
        ).toEqual({
            ok: true,
            root: {
                id: "/workspace/packages/app",
                name: "app",
                path: "/workspace/packages/app",
                trusted: false,
                active: false,
            },
        });
        expect(resolveWorkspaceRootRequest("packages/app", active, ROOTS)).toEqual({
            ok: true,
            root: expect.objectContaining({
                path: "/workspace/packages/app",
            }),
        });
        expect(resolveWorkspaceRootRequest("/workspace/src", active, ROOTS)).toEqual(
            {
                ok: false,
                message: "The requested root is not an open workspace root.",
            },
        );
    });

    it("normalizes watcher bursts into workspace file-change events", () => {
        expect(
            normalizeFolderChangeEvent(
                {
                    changes: [
                        {
                            path: "/workspace/src/app.ts",
                            kind: "change",
                        },
                        { path: "/workspace/src/new.ts", kind: "create" },
                    ],
                },
                "/workspace",
            ),
        ).toEqual({
            rootPath: "/workspace",
            changes: [
                {
                    path: "/workspace/src/app.ts",
                    relativePath: "src/app.ts",
                    kind: "change",
                },
                {
                    path: "/workspace/src/new.ts",
                    relativePath: "src/new.ts",
                    kind: "create",
                },
            ],
        });
        expect(
            normalizeFolderChangeEvent({ path: "/workspace/a.ts" }, "/workspace"),
        ).toEqual({
            rootPath: "/workspace",
            changes: [
                {
                    path: "/workspace/a.ts",
                    relativePath: "a.ts",
                    kind: "unknown",
                },
            ],
        });
        expect(normalizeFolderChangeEvent({}, "/workspace")).toBeNull();
        expect(normalizeFolderChangeEvent(undefined, "/workspace")).toBeNull();
    });
});
