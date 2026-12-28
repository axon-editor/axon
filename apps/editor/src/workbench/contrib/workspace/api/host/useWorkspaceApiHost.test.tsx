/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import type {
    WorkspaceApiHostRequest,
    WorkspaceApiHostResult,
} from "@axon-editor/shared/workspace/extensionApi/workspaceApi";
import type { FolderChangeEvent } from "@axon-editor/shared/workspace/fs";
import type { WorkspaceRootInput } from "../model/workspaceApiModel";
import { useWorkspaceApiHost } from "./useWorkspaceApiHost";

const apiMocks = vi.hoisted(() => ({
    getTree: vi.fn(),
    readFile: vi.fn(),
    searchWorkspace: vi.fn(),
    writeFile: vi.fn(),
}));

vi.mock("@axon-editor/renderer/shared/lib/backend/api", () => ({
    getTree: apiMocks.getTree,
    readFile: apiMocks.readFile,
    searchWorkspace: apiMocks.searchWorkspace,
    writeFile: apiMocks.writeFile,
}));

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const ROOTS: WorkspaceRootInput[] = [
    { id: "/workspace", name: "workspace", path: "/workspace", trusted: true },
    { id: "/workspace-other", name: "other", path: "/workspace-other", trusted: false },
];

interface HarnessProps {
    activeRootId?: string | null;
    folderPath?: string | null;
    workspaceRoots?: WorkspaceRootInput[];
    workspaceTrusted?: boolean;
}

const Harness = ({
    activeRootId = "/workspace",
    folderPath = "/workspace",
    workspaceRoots = ROOTS,
    workspaceTrusted = true,
}: HarnessProps) => {
    useWorkspaceApiHost({
        activeRootId,
        folderPath,
        workspaceRoots,
        workspaceTrusted,
    });
    return null;
};

describe("useWorkspaceApiHost", () => {
    let container: HTMLDivElement;
    let root: Root;
    let requestListener: ((request: WorkspaceApiHostRequest) => void) | null;
    let folderListener: ((event?: FolderChangeEvent) => void) | null;
    let reportResult: ReturnType<typeof vi.fn>;
    let reportFileChange: ReturnType<typeof vi.fn>;
    let getWorkspaceIndex: ReturnType<typeof vi.fn>;
    let originalAxon: unknown;

    beforeAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    });

    afterAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    });

    beforeEach(() => {
        originalAxon = window.axon;
        requestListener = null;
        folderListener = null;
        reportResult = vi.fn();
        reportFileChange = vi.fn();
        getWorkspaceIndex = vi.fn();
        apiMocks.getTree.mockReset();
        apiMocks.readFile.mockReset();
        apiMocks.searchWorkspace.mockReset();
        apiMocks.writeFile.mockReset();
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: {
                onWorkspaceApiRequest: (
                    callback: (request: WorkspaceApiHostRequest) => void,
                ) => {
                    requestListener = callback;
                    return () => {
                        requestListener = null;
                    };
                },
                reportWorkspaceApiResult: reportResult,
                onFolderChanged: (
                    callback: (event?: FolderChangeEvent) => void,
                ) => {
                    folderListener = callback;
                    return () => {
                        folderListener = null;
                    };
                },
                reportWorkspaceApiFileChange: reportFileChange,
                getWorkspaceIndex,
            },
        });
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: originalAxon,
        });
    });

    const renderHost = (props: HarnessProps = {}) => {
        act(() => root.render(<Harness {...props} />));
    };

    const sendRequest = async (request: WorkspaceApiHostRequest) => {
        if (!requestListener) {
            throw new Error("Expected a workspace API host listener.");
        }
        await act(async () => {
            requestListener?.(request);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
        });
        return reportResult.mock.calls.at(-1)?.[1] as
            | WorkspaceApiHostResult
            | undefined;
    };

    it("returns workspace roots and the active root", async () => {
        renderHost();

        const roots = await sendRequest({
            requestId: "roots-1",
            operation: "getRoots",
        });
        expect(roots).toEqual({
            ok: true,
            message: "Listed workspace roots.",
            roots: [
                {
                    id: "/workspace",
                    name: "workspace",
                    path: "/workspace",
                    trusted: true,
                    active: true,
                },
                {
                    id: "/workspace-other",
                    name: "other",
                    path: "/workspace-other",
                    trusted: false,
                    active: false,
                },
            ],
        });

        const active = await sendRequest({
            requestId: "active-1",
            operation: "getActiveRoot",
        });
        expect(active).toEqual({
            ok: true,
            message: "Active workspace root.",
            root: expect.objectContaining({ path: "/workspace", active: true }),
        });
    });

    it("lists directories and handles file read, write, search, and index", async () => {
        renderHost();
        apiMocks.getTree.mockResolvedValue({
            name: "src",
            path: "/workspace/src",
            is_dir: true,
            children: [
                { name: "app.ts", path: "/workspace/src/app.ts", is_dir: false },
            ],
        });
        apiMocks.readFile.mockResolvedValue({
            path: "/workspace/src/app.ts",
            content: "export const app = true;\n",
            readOnly: false,
            external: false,
        });
        apiMocks.writeFile.mockResolvedValue(undefined);
        apiMocks.searchWorkspace.mockResolvedValue([
            {
                path: "/workspace/src/app.ts",
                line: 1,
                column: 1,
                preview: "export const app = true;",
            },
        ]);
        getWorkspaceIndex.mockResolvedValue({
            workspacePath: "/workspace",
            generatedAt: "2026-12-28T12:00:00.000Z",
            indexedFileCount: 1,
            folderCount: 1,
            truncated: false,
            languageCounts: { typescript: 1 },
            files: [
                {
                    name: "app.ts",
                    path: "/workspace/src/app.ts",
                    relativePath: "src/app.ts",
                    extension: ".ts",
                    languageId: "typescript",
                    sizeBytes: 24,
                    modifiedAt: "2026-12-28T11:00:00.000Z",
                },
            ],
        });

        await sendRequest({
            requestId: "dir-1",
            operation: "readDirectory",
            request: { path: "src" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("dir-1", {
            ok: true,
            message: "Listed 1 entries.",
            path: "/workspace/src",
            entries: [
                {
                    name: "app.ts",
                    path: "/workspace/src/app.ts",
                    relativePath: "src/app.ts",
                    kind: "file",
                },
            ],
        });
        expect(apiMocks.getTree).toHaveBeenCalledWith(
            "/workspace/src",
            "/workspace",
        );

        await sendRequest({
            requestId: "read-1",
            operation: "readFile",
            request: { path: "src/app.ts" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("read-1", {
            ok: true,
            message: "Read /workspace/src/app.ts.",
            file: {
                path: "/workspace/src/app.ts",
                relativePath: "src/app.ts",
                content: "export const app = true;\n",
                readOnly: false,
                external: false,
            },
        });

        await sendRequest({
            requestId: "write-1",
            operation: "writeFile",
            request: { path: "src/app.ts", content: "next" },
        });
        expect(apiMocks.writeFile).toHaveBeenCalledWith(
            "/workspace/src/app.ts",
            "next",
            "/workspace",
        );
        expect(reportResult).toHaveBeenLastCalledWith("write-1", {
            ok: true,
            message: "Wrote /workspace/src/app.ts.",
            path: "/workspace/src/app.ts",
        });

        await sendRequest({
            requestId: "search-1",
            operation: "search",
            request: { query: "export" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("search-1", {
            ok: true,
            message: "Found 1 matches.",
            matches: [
                {
                    path: "/workspace/src/app.ts",
                    relativePath: "src/app.ts",
                    line: 1,
                    column: 1,
                    preview: "export const app = true;",
                },
            ],
        });

        await sendRequest({
            requestId: "index-1",
            operation: "getIndex",
            request: {},
        });
        expect(getWorkspaceIndex).toHaveBeenCalledWith("/workspace");
        expect(reportResult).toHaveBeenLastCalledWith("index-1", {
            ok: true,
            message: "Loaded workspace index.",
            index: expect.objectContaining({
                workspacePath: "/workspace",
                indexedFileCount: 1,
            }),
        });
    });

    it("blocks file access for untrusted workspaces and paths outside roots", async () => {
        renderHost({ workspaceTrusted: false });
        await sendRequest({
            requestId: "untrusted-1",
            operation: "readFile",
            request: { path: "src/app.ts" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("untrusted-1", {
            ok: false,
            message:
                "Workspace access is disabled until this workspace is trusted.",
        });
        expect(apiMocks.readFile).not.toHaveBeenCalled();

        act(() => root.unmount());
        root = createRoot(container);
        renderHost();
        await sendRequest({
            requestId: "outside-1",
            operation: "readFile",
            request: { path: "/outside/app.ts" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("outside-1", {
            ok: false,
            message: "Path is outside the approved workspaces.",
        });
        expect(apiMocks.readFile).not.toHaveBeenCalled();
    });

    it("forwards normalized folder changes only for trusted workspaces", () => {
        renderHost();
        if (!folderListener) {
            throw new Error("Expected a folder change listener.");
        }
        folderListener({
            changes: [
                { path: "/workspace/src/app.ts", kind: "change" },
            ],
        });
        expect(reportFileChange).toHaveBeenCalledWith({
            rootPath: "/workspace",
            changes: [
                {
                    path: "/workspace/src/app.ts",
                    relativePath: "src/app.ts",
                    kind: "change",
                },
            ],
        });

        reportFileChange.mockClear();
        folderListener({});
        expect(reportFileChange).not.toHaveBeenCalled();
    });
});
