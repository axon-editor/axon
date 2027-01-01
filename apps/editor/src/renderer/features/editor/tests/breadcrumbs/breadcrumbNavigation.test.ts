/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { type FileNode } from "@axon-editor/renderer/shared/lib/backend/api";
import {
    filterFolderChildren,
    sortFolderChildren,
} from "../../components/navigation/breadcrumbs/folder/model/folderChildren";
import { buildBreadcrumbPathItems } from "../../components/navigation/breadcrumbs/path/model/breadcrumbPath";

const node = (name: string, isDir: boolean): FileNode => ({
    name,
    path: `/workspace/${name}`,
    is_dir: isDir,
});

describe("breadcrumb path items", () => {
    it("builds selectable absolute paths for every segment", () => {
        expect(buildBreadcrumbPathItems("/workspace/src/App.tsx")).toEqual([
            {
                name: "workspace",
                path: "/workspace",
                isDirectory: true,
            },
            {
                name: "src",
                path: "/workspace/src",
                isDirectory: true,
            },
            {
                name: "App.tsx",
                path: "/workspace/src/App.tsx",
                isDirectory: false,
            },
        ]);
    });

    it("starts at the workspace root when a workspace is open", () => {
        expect(
            buildBreadcrumbPathItems(
                "/Users/mac/projects/axon/src/App.tsx",
                "/Users/mac/projects/axon",
            ).map((item) => ({
                name: item.name,
                path: item.path,
            })),
        ).toEqual([
            { name: "axon", path: "/Users/mac/projects/axon" },
            { name: "src", path: "/Users/mac/projects/axon/src" },
            {
                name: "App.tsx",
                path: "/Users/mac/projects/axon/src/App.tsx",
            },
        ]);
    });

    it("normalizes Windows separators while preserving drive paths", () => {
        expect(
            buildBreadcrumbPathItems("C:\\Users\\gorden\\app.ts").map(
                (item) => item.path,
            ),
        ).toEqual(["C:", "C:/Users", "C:/Users/gorden", "C:/Users/gorden/app.ts"]);
    });

    it("handles root files and empty paths", () => {
        expect(buildBreadcrumbPathItems("/file.ts")).toEqual([
            {
                name: "file.ts",
                path: "/file.ts",
                isDirectory: false,
            },
        ]);
        expect(buildBreadcrumbPathItems("")).toEqual([]);
    });
});

describe("breadcrumb folder children", () => {
    const children = [
        node("zeta.ts", false),
        node("src", true),
        node("alpha.ts", false),
        node("docs", true),
    ];

    it("sorts folders before files and then by name", () => {
        expect(sortFolderChildren(children).map((child) => child.name)).toEqual(
            ["docs", "src", "alpha.ts", "zeta.ts"],
        );
    });

    it("filters children case-insensitively", () => {
        expect(
            filterFolderChildren(children, "ALPHA").map((child) => child.name),
        ).toEqual(["alpha.ts"]);
        expect(filterFolderChildren(children, "  ")).toHaveLength(4);
    });
});
