/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type {
    WorkspaceEntry,
    WorkspaceFilesChangedEvent,
    WorkspaceIndexSummary,
    WorkspaceRootInfo,
} from "@axon/workspace-api";
import type { WorkspaceApiHostRequest } from "../../../../shared/workspace/extensionApi/workspaceApi";
import { createWorkspaceHost } from "./workspaceHost";

const RENDERER_ID = 41;
const OTHER_RENDERER_ID = 42;
const EXTENSION_ID = "axon.test.workspace";
const OTHER_EXTENSION_ID = "axon.other.workspace";
const ROOT: WorkspaceRootInfo = {
    id: "/workspace",
    name: "workspace",
    path: "/workspace",
    trusted: true,
    active: true,
};
const ENTRY: WorkspaceEntry = {
    name: "app.ts",
    path: "/workspace/src/app.ts",
    relativePath: "src/app.ts",
    kind: "file",
};
const INDEX: WorkspaceIndexSummary = {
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
            sizeBytes: 120,
            modifiedAt: "2026-12-28T11:00:00.000Z",
        },
    ],
};

describe("WorkspaceHost", () => {
    it("routes root queries and maps directory and file results", async () => {
        const requests: WorkspaceApiHostRequest[] = [];
        const host = createWorkspaceHost({
            sendToRenderer: (rendererId, request) => {
                expect(rendererId).toBe(RENDERER_ID);
                requests.push(request);
                return true;
            },
        });

        const rootsPromise = host.getRoots(RENDERER_ID);
        const rootsRequest = requests[0];
        if (!rootsRequest) throw new Error("Expected a roots request.");
        expect(rootsRequest.operation).toBe("getRoots");
        host.handleResult(RENDERER_ID, {
            requestId: rootsRequest.requestId,
            result: { ok: true, message: "Listed roots.", roots: [ROOT] },
        });
        await expect(rootsPromise).resolves.toEqual([ROOT]);

        const activePromise = host.getActiveRoot(RENDERER_ID);
        const activeRequest = requests[1];
        if (!activeRequest) throw new Error("Expected an active root request.");
        expect(activeRequest.operation).toBe("getActiveRoot");
        host.handleResult(RENDERER_ID, {
            requestId: activeRequest.requestId,
            result: { ok: true, message: "Active root.", root: ROOT },
        });
        await expect(activePromise).resolves.toEqual(ROOT);

        const directoryPromise = host.readDirectory(RENDERER_ID, {
            path: "src",
        });
        const directoryRequest = requests[2];
        if (!directoryRequest)
            throw new Error("Expected a directory request.");
        expect(directoryRequest).toMatchObject({
            operation: "readDirectory",
            request: { path: "src" },
        });
        host.handleResult(RENDERER_ID, {
            requestId: directoryRequest.requestId,
            result: {
                ok: true,
                message: "Listed 1 entries.",
                path: "/workspace/src",
                entries: [ENTRY],
            },
        });
        await expect(directoryPromise).resolves.toEqual({
            ok: true,
            message: "Listed 1 entries.",
            path: "/workspace/src",
            entries: [ENTRY],
        });

        const readPromise = host.readFile(RENDERER_ID, {
            path: "src/app.ts",
        });
        const readRequest = requests[3];
        if (!readRequest) throw new Error("Expected a read request.");
        host.handleResult(RENDERER_ID, {
            requestId: readRequest.requestId,
            result: {
                ok: true,
                message: "Read /workspace/src/app.ts.",
                file: {
                    path: "/workspace/src/app.ts",
                    relativePath: "src/app.ts",
                    content: "export const app = true;\n",
                    readOnly: false,
                    external: false,
                },
            },
        });
        await expect(readPromise).resolves.toEqual({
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

        const writePromise = host.writeFile(RENDERER_ID, {
            path: "src/app.ts",
            content: "next",
        });
        const writeRequest = requests[4];
        if (!writeRequest) throw new Error("Expected a write request.");
        host.handleResult(RENDERER_ID, {
            requestId: writeRequest.requestId,
            result: {
                ok: true,
                message: "Wrote /workspace/src/app.ts.",
                path: "/workspace/src/app.ts",
            },
        });
        await expect(writePromise).resolves.toEqual({
            ok: true,
            message: "Wrote /workspace/src/app.ts.",
            path: "/workspace/src/app.ts",
        });
    });

    it("routes search and index requests with renderer-mapped payloads", async () => {
        const requests: WorkspaceApiHostRequest[] = [];
        const host = createWorkspaceHost({
            sendToRenderer: (_rendererId, request) => {
                requests.push(request);
                return true;
            },
        });

        const searchPromise = host.search(RENDERER_ID, {
            query: " createWindow ",
            rootPath: "/workspace",
        });
        const searchRequest = requests[0];
        if (!searchRequest) throw new Error("Expected a search request.");
        expect(searchRequest).toMatchObject({
            operation: "search",
            request: { query: "createWindow", rootPath: "/workspace" },
        });
        const match = {
            path: "/workspace/src/app.ts",
            relativePath: "src/app.ts",
            line: 2,
            column: 4,
            preview: "createWindow()",
        };
        host.handleResult(RENDERER_ID, {
            requestId: searchRequest.requestId,
            result: {
                ok: true,
                message: "Found 1 matches.",
                matches: [match],
            },
        });
        await expect(searchPromise).resolves.toEqual({
            ok: true,
            message: "Found 1 matches.",
            matches: [match],
        });

        const indexPromise = host.getIndex(RENDERER_ID, {
            rootPath: "/workspace",
        });
        const indexRequest = requests[1];
        if (!indexRequest) throw new Error("Expected an index request.");
        expect(indexRequest).toMatchObject({
            operation: "getIndex",
            request: { rootPath: "/workspace" },
        });
        host.handleResult(RENDERER_ID, {
            requestId: indexRequest.requestId,
            result: {
                ok: true,
                message: "Loaded workspace index.",
                index: INDEX,
            },
        });
        await expect(indexPromise).resolves.toEqual({
            ok: true,
            message: "Loaded workspace index.",
            index: INDEX,
        });
    });

    it("rejects malformed requests before sending them to a renderer", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createWorkspaceHost({ sendToRenderer });

        await expect(host.readFile(RENDERER_ID, {})).resolves.toEqual({
            ok: false,
            message: "File path is required.",
        });
        await expect(
            host.writeFile(RENDERER_ID, { path: "a.ts", content: 3 }),
        ).resolves.toEqual({
            ok: false,
            message: "File content must be a string.",
        });
        await expect(
            host.readDirectory(RENDERER_ID, { path: "   " }),
        ).resolves.toEqual({
            ok: false,
            message: "Directory path cannot be empty.",
        });
        await expect(
            host.search(RENDERER_ID, { query: "  " }),
        ).resolves.toEqual({
            ok: false,
            message: "A search query is required.",
            matches: [],
        });
        await expect(
            host.getIndex(RENDERER_ID, { rootPath: "" }),
        ).resolves.toEqual({
            ok: false,
            message: "Index root path cannot be empty.",
        });
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("ignores results from another renderer and returns empty queries on failures", async () => {
        const requests: WorkspaceApiHostRequest[] = [];
        const host = createWorkspaceHost({
            sendToRenderer: (_rendererId, request) => {
                requests.push(request);
                return true;
            },
        });

        const pending = host.getRoots(RENDERER_ID);
        const request = requests[0];
        if (!request) throw new Error("Expected a roots request.");
        host.handleResult(OTHER_RENDERER_ID, {
            requestId: request.requestId,
            result: { ok: true, message: "Wrong window.", roots: [ROOT] },
        });
        host.handleResult(RENDERER_ID, {
            requestId: request.requestId,
            result: { ok: true, message: "Listed roots.", roots: [] },
        });
        await expect(pending).resolves.toEqual([]);
        await expect(host.getActiveRoot(null)).resolves.toBeNull();
        await expect(host.getRoots(null)).resolves.toEqual([]);
    });

    it("scopes file-change events by renderer and cleans up listeners", () => {
        const host = createWorkspaceHost({
            sendToRenderer: () => true,
        });
        const extensionListener = vi.fn();
        const otherRendererListener = vi.fn();
        const nullRendererListener = vi.fn();
        const first = host.onFilesChanged(
            EXTENSION_ID,
            RENDERER_ID,
            extensionListener,
        );
        host.onFilesChanged(OTHER_EXTENSION_ID, OTHER_RENDERER_ID, otherRendererListener);
        host.onFilesChanged(OTHER_EXTENSION_ID, null, nullRendererListener);

        const event: WorkspaceFilesChangedEvent = {
            rootPath: "/workspace",
            changes: [
                {
                    path: "/workspace/src/app.ts",
                    relativePath: "src/app.ts",
                    kind: "change",
                },
            ],
        };
        host.handleEvent(RENDERER_ID, {
            event: "files-changed",
            payload: event,
        });

        expect(extensionListener).toHaveBeenCalledWith(event);
        expect(nullRendererListener).toHaveBeenCalledWith(event);
        expect(otherRendererListener).not.toHaveBeenCalled();

        first.dispose();
        host.handleEvent(RENDERER_ID, {
            event: "files-changed",
            payload: event,
        });
        expect(extensionListener).toHaveBeenCalledTimes(1);

        host.handleEvent(RENDERER_ID, {
            event: "files-changed",
            payload: { rootPath: "/workspace", changes: [] },
        });
        expect(nullRendererListener).toHaveBeenCalledTimes(2);

        host.releaseExtension(OTHER_EXTENSION_ID);
        host.handleEvent(OTHER_RENDERER_ID, {
            event: "files-changed",
            payload: event,
        });
        expect(otherRendererListener).not.toHaveBeenCalled();
    });
});
