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
    GitApiHostRequest,
    GitApiHostResult,
} from "@axon-editor/shared/git/extensionApi/gitApi";
import { useGitApiHost } from "./useGitApiHost";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const ROOTS = [{ path: "/workspace" }];

interface HarnessProps {
    activeFilePath?: string | null;
    folderPath?: string | null;
    workspaceTrusted?: boolean;
}

const Harness = ({
    activeFilePath = "/workspace/src/app.ts",
    folderPath = "/workspace",
    workspaceTrusted = true,
}: HarnessProps) => {
    useGitApiHost({
        activeFilePath,
        folderPath,
        handleFileSelect: () => undefined,
        refreshGitStatus: async () => undefined,
        setDiffFilePath: () => undefined,
        setDiffOpen: () => undefined,
        setSidebarCollapsed: () => undefined,
        setSidebarView: () => undefined,
        setSourceControlOpen: () => undefined,
        workspaceRoots: ROOTS,
        workspaceTrusted,
    });
    return null;
};

describe("useGitApiHost", () => {
    let container: HTMLDivElement;
    let root: Root;
    let listener: ((request: GitApiHostRequest) => void) | null;
    let reportResult: ReturnType<typeof vi.fn>;
    let originalAxon: unknown;

    beforeAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    });

    afterAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    });

    beforeEach(() => {
        originalAxon = window.axon;
        listener = null;
        reportResult = vi.fn();
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: {
                onGitApiRequest: (
                    callback: (request: GitApiHostRequest) => void,
                ) => {
                    listener = callback;
                    return () => {
                        listener = null;
                    };
                },
                reportGitApiResult: reportResult,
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

    const sendRequest = async (request: GitApiHostRequest) => {
        if (!listener) throw new Error("Expected a Git API host listener.");
        await act(async () => {
            listener?.(request);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
        });
        return reportResult.mock.calls.at(-1)?.[1] as
            | GitApiHostResult
            | undefined;
    };

    it("routes status and diff queries through the preload Git bridge", async () => {
        const status = {
            isRepository: true,
            root: "/workspace",
            branch: "main",
            changes: [],
            ignoredPaths: [],
        };
        const diff = {
            path: "/workspace/src/app.ts",
            diff: "@@ -1 +1 @@",
            binary: false,
        };
        const getGitStatus = vi.fn(async () => status);
        const getGitDiff = vi.fn(async () => diff);
        Object.assign(window.axon, { getGitStatus, getGitDiff });
        act(() => root.render(<Harness />));

        await sendRequest({
            requestId: "status-1",
            operation: "getStatus",
            request: {},
        });
        expect(getGitStatus).toHaveBeenCalledWith("/workspace");
        expect(reportResult).toHaveBeenLastCalledWith("status-1", {
            ok: true,
            message: "Loaded Git status.",
            status,
        });

        await sendRequest({
            requestId: "diff-1",
            operation: "getDiff",
            request: { filePath: "src/app.ts", staged: false },
        });
        expect(getGitDiff).toHaveBeenCalledWith(
            "/workspace",
            "/workspace/src/app.ts",
            false,
            undefined,
        );
        expect(reportResult).toHaveBeenLastCalledWith("diff-1", {
            ok: true,
            message: "Loaded Git diff.",
            diff,
        });
    });

    it("opens Source Control, diff, graph, and History surfaces", async () => {
        const openers = {
            setSourceControlOpen: vi.fn(),
            setDiffFilePath: vi.fn(),
            setDiffOpen: vi.fn(),
            handleFileSelect: vi.fn(),
            setSidebarCollapsed: vi.fn(),
            setSidebarView: vi.fn(),
            refreshGitStatus: vi.fn(async () => undefined),
        };
        const HarnessWithCallbacks = () => {
            useGitApiHost({
                activeFilePath: "/workspace/src/app.ts",
                folderPath: "/workspace",
                workspaceRoots: ROOTS,
                workspaceTrusted: true,
                ...openers,
            });
            return null;
        };
        act(() => root.render(<HarnessWithCallbacks />));

        await sendRequest({
            requestId: "sc-1",
            operation: "openSourceControl",
        });
        expect(openers.setSourceControlOpen).toHaveBeenCalledWith(true);

        await sendRequest({
            requestId: "diff-open-1",
            operation: "openDiff",
            request: {},
        });
        expect(openers.setDiffFilePath).toHaveBeenCalledWith(
            "/workspace/src/app.ts",
        );
        expect(openers.setDiffOpen).toHaveBeenCalledWith(true);

        await sendRequest({
            requestId: "diff-open-2",
            operation: "openDiff",
            request: { filePath: "src/other.ts" },
        });
        expect(openers.setDiffFilePath).toHaveBeenLastCalledWith(
            "/workspace/src/other.ts",
        );

        await sendRequest({ requestId: "graph-1", operation: "openGraph" });
        expect(openers.handleFileSelect).toHaveBeenCalledWith(
            "axon://git/graph",
        );

        await sendRequest({ requestId: "history-1", operation: "openHistory" });
        expect(openers.setSidebarCollapsed).toHaveBeenCalledWith(false);
        expect(openers.setSidebarView).toHaveBeenCalledWith("history");
        expect(openers.refreshGitStatus).toHaveBeenCalledWith({
            silent: true,
        });
    });

    it("runs mutations with resolved paths and reports action results", async () => {
        const action = { ok: true, message: "Staged." };
        const runGitAction = vi.fn(async () => action);
        Object.assign(window.axon, { runGitAction });
        act(() => root.render(<Harness />));

        await sendRequest({
            requestId: "action-1",
            operation: "runAction",
            request: { filePath: "src/app.ts", action: "stage" },
        });
        expect(runGitAction).toHaveBeenCalledWith(
            "/workspace",
            "/workspace/src/app.ts",
            "stage",
        );
        expect(reportResult).toHaveBeenLastCalledWith("action-1", {
            ok: true,
            message: "Ran Git action.",
            action,
        });
    });

    it("rejects untrusted workspaces and paths outside open roots", async () => {
        act(() => root.render(<Harness workspaceTrusted={false} />));
        await sendRequest({
            requestId: "untrusted-1",
            operation: "getStatus",
            request: {},
        });
        expect(reportResult).toHaveBeenLastCalledWith("untrusted-1", {
            ok: false,
            message: "Git is disabled until this workspace is trusted.",
        });

        act(() => root.render(<Harness />));
        await sendRequest({
            requestId: "outside-1",
            operation: "openDiff",
            request: { filePath: "/outside/app.ts" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("outside-1", {
            ok: false,
            message: "Path is outside the approved workspaces.",
        });

        await sendRequest({
            requestId: "traversal-1",
            operation: "getDiff",
            request: { filePath: "../outside.ts" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("traversal-1", {
            ok: false,
            message: "Git paths cannot contain parent directory segments.",
        });
    });
});
