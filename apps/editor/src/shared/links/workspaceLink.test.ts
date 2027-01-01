/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    parentDirectoryOf,
    resolveWorkspaceLink,
    resolveWorkspaceFilePath,
} from "./workspaceLink";

const WORKSPACE = "/workspace";

describe("workspaceLink", () => {
    it("keeps external links external", () => {
        expect(
            resolveWorkspaceLink("https://example.com/axon", {
                workspaceRoot: WORKSPACE,
            }),
        ).toEqual({ kind: "external", href: "https://example.com/axon" });
        expect(
            resolveWorkspaceLink("mailto:hello@example.com", {
                workspaceRoot: WORKSPACE,
            }),
        ).toEqual({ kind: "external", href: "mailto:hello@example.com" });
        expect(
            resolveWorkspaceLink("tel:+15555550100", {
                workspaceRoot: WORKSPACE,
            }),
        ).toEqual({ kind: "external", href: "tel:+15555550100" });
    });

    it("recognizes in-page anchors", () => {
        expect(
            resolveWorkspaceLink("#install", { workspaceRoot: WORKSPACE }),
        ).toEqual({ kind: "anchor", id: "install" });
    });

    it("opens dev server file links in the workspace", () => {
        expect(
            resolveWorkspaceLink(
                "http://127.0.0.1:5173/packages/extension-api/README.md",
                { workspaceRoot: WORKSPACE },
            ),
        ).toEqual({
            kind: "file",
            path: "/workspace/packages/extension-api/README.md",
            suffix: "",
        });

        expect(
            resolveWorkspaceLink(
                "http://localhost:5173/packages/extension-api/README.md#install",
                { workspaceRoot: WORKSPACE },
            ),
        ).toEqual({
            kind: "file",
            path: "/workspace/packages/extension-api/README.md",
            suffix: "",
        });
    });

    it("resolves relative, root-relative, and file URL links", () => {
        expect(
            resolveWorkspaceLink("packages/extension-api/README.md", {
                workspaceRoot: WORKSPACE,
            }),
        ).toEqual({
            kind: "file",
            path: "/workspace/packages/extension-api/README.md",
            suffix: "",
        });

        expect(
            resolveWorkspaceLink("/packages/extension-api/README.md", {
                workspaceRoot: WORKSPACE,
            }),
        ).toEqual({
            kind: "file",
            path: "/workspace/packages/extension-api/README.md",
            suffix: "",
        });

        expect(
            resolveWorkspaceLink(
                "file:///workspace/packages/extension-api/README.md",
                { workspaceRoot: WORKSPACE },
            ),
        ).toEqual({
            kind: "file",
            path: "/workspace/packages/extension-api/README.md",
            suffix: "",
        });
    });

    it("resolves document-relative links from the current file directory", () => {
        expect(
            resolveWorkspaceLink("../docs/NOTES.md#intro", {
                workspaceRoot: WORKSPACE,
                baseDirectory: "/workspace/site",
            }),
        ).toEqual({
            kind: "file",
            path: "/workspace/docs/NOTES.md",
            suffix: "#intro",
        });
        expect(parentDirectoryOf("/workspace/site/README.md")).toBe(
            "/workspace/site",
        );
    });

    it("rejects paths that escape the workspace", () => {
        expect(
            resolveWorkspaceLink("../outside.md", {
                workspaceRoot: WORKSPACE,
                baseDirectory: "/workspace/site",
            }),
        ).toEqual({
            kind: "file",
            path: "/workspace/outside.md",
            suffix: "",
        });
        expect(
            resolveWorkspaceLink("../../outside.md", {
                workspaceRoot: WORKSPACE,
                baseDirectory: "/workspace/site",
            }),
        ).toEqual({ kind: "invalid", reason: "outside-workspace" });
        expect(
            resolveWorkspaceLink("%2e%2e/%2e%2e/outside.md", {
                workspaceRoot: WORKSPACE,
                baseDirectory: "/workspace/site",
            }),
        ).toEqual({ kind: "invalid", reason: "outside-workspace" });
        expect(
            resolveWorkspaceLink("%2e%2e/outside.md", {
                workspaceRoot: WORKSPACE,
            }),
        ).toEqual({ kind: "invalid", reason: "outside-workspace" });
        expect(
            resolveWorkspaceLink("../outside.md", {
                workspaceRoot: WORKSPACE,
            }),
        ).toEqual({ kind: "invalid", reason: "outside-workspace" });
        expect(
            resolveWorkspaceLink(
                "http://127.0.0.1:5173/%2e%2e/outside.md",
                { workspaceRoot: WORKSPACE },
            ),
        ).toEqual({ kind: "invalid", reason: "outside-workspace" });
        expect(
            resolveWorkspaceLink("file:///outside/README.md", {
                workspaceRoot: WORKSPACE,
            }),
        ).toEqual({ kind: "invalid", reason: "outside-workspace" });
        expect(resolveWorkspaceFilePath("../outside", WORKSPACE)).toBeNull();
    });

    it("does not treat unsupported schemes as workspace files", () => {
        expect(
            resolveWorkspaceLink("data:text/plain,hello", {
                workspaceRoot: WORKSPACE,
            }),
        ).toEqual({ kind: "invalid", reason: "unsupported" });
        expect(
            resolveWorkspaceLink("axon://local/ticket", {
                workspaceRoot: WORKSPACE,
            }),
        ).toEqual({ kind: "invalid", reason: "unsupported" });
        expect(
            resolveWorkspaceLink("javascript:alert(1)", {
                workspaceRoot: WORKSPACE,
            }),
        ).toEqual({ kind: "invalid", reason: "unsupported" });
    });

    it("requires a workspace for local links but still opens external links", () => {
        expect(
            resolveWorkspaceLink("README.md", { workspaceRoot: null }),
        ).toEqual({ kind: "invalid", reason: "unsupported" });
        expect(
            resolveWorkspaceLink("https://example.com/axon", {
                workspaceRoot: null,
            }),
        ).toEqual({ kind: "external", href: "https://example.com/axon" });
    });
});
