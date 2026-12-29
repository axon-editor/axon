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
    LanguageServerStatus,
    LanguageToolStatus,
} from "@axon/languages-api";
import type {
    LanguagesApiHostRequest,
    LanguagesApiHostResult,
} from "@axon-editor/shared/languages/extensionApi/languagesApi";
import { useLanguagesApiHost } from "./useLanguagesApiHost";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const ROOTS = [{ path: "/workspace" }];
const SERVER: LanguageServerStatus = {
    id: "typescript",
    label: "TypeScript",
    languages: ["typescript"],
    status: "running",
    available: true,
    relevant: true,
    running: true,
    startable: true,
    bundled: true,
    command: "node",
    detail: "Running from Axon's bundled server",
    installHint: "Bundled",
};
const TOOL: LanguageToolStatus = {
    id: "rust",
    label: "Rust Analyzer",
    languages: ["rust"],
    installed: true,
    supported: true,
    updateAvailable: false,
    requiredBy: [],
    missingDependencies: [],
    detail: "Installed",
};

interface HarnessProps {
    folderPath?: string | null;
    setLanguageToolsOpen?: (open: boolean) => void;
    workspaceTrusted?: boolean;
}

const Harness = ({
    folderPath = "/workspace",
    setLanguageToolsOpen = () => undefined,
    workspaceTrusted = true,
}: HarnessProps) => {
    useLanguagesApiHost({
        folderPath,
        setLanguageToolsOpen,
        workspaceRoots: ROOTS,
        workspaceTrusted,
    });
    return null;
};

describe("useLanguagesApiHost", () => {
    let container: HTMLDivElement;
    let root: Root;
    let listener: ((request: LanguagesApiHostRequest) => void) | null;
    let diagnosticsListener:
        | ((event: {
              folderPath: string;
              filePath: string;
              serverId: string;
              diagnostics: Array<{
                  id: string;
                  path: string;
                  message: string;
                  line: number;
                  column: number;
                  severity: "error";
                  source: string | null;
              }>;
          }) => void)
        | null;
    let logListener:
        | ((event: {
              folderPath: string;
              serverId: string;
              level: "info" | "error";
              message: string;
          }) => void)
        | null;
    let reportResult: ReturnType<typeof vi.fn>;
    let reportEvent: ReturnType<typeof vi.fn>;
    let getLanguageServerStatus: ReturnType<typeof vi.fn>;
    let getWorkspaceLanguageServerStatus: ReturnType<typeof vi.fn>;
    let startLanguageServers: ReturnType<typeof vi.fn>;
    let startLanguageServerForLanguage: ReturnType<typeof vi.fn>;
    let stopLanguageServers: ReturnType<typeof vi.fn>;
    let refreshLanguageServerDiagnostics: ReturnType<typeof vi.fn>;
    let listManagedLanguageTools: ReturnType<typeof vi.fn>;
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
        diagnosticsListener = null;
        logListener = null;
        reportResult = vi.fn();
        reportEvent = vi.fn();
        getLanguageServerStatus = vi.fn(async () => [SERVER]);
        getWorkspaceLanguageServerStatus = vi.fn(async () => [SERVER]);
        startLanguageServers = vi.fn(async () => ({
            ok: true,
            message: "Started language servers.",
            servers: [SERVER],
        }));
        startLanguageServerForLanguage = vi.fn(async () => ({
            ok: true,
            message: "Started TypeScript language server.",
            servers: [SERVER],
        }));
        stopLanguageServers = vi.fn(async () => ({
            ok: true,
            message: "Stopped language servers.",
            servers: [SERVER],
        }));
        refreshLanguageServerDiagnostics = vi.fn(async () => ({
            ok: true,
            message: "Refreshed diagnostics.",
            serverIds: ["typescript"],
        }));
        listManagedLanguageTools = vi.fn(async () => [TOOL]);
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: {
                onLanguagesApiRequest: (
                    callback: (request: LanguagesApiHostRequest) => void,
                ) => {
                    listener = callback;
                    return () => {
                        listener = null;
                    };
                },
                reportLanguagesApiResult: reportResult,
                reportLanguagesApiEvent: reportEvent,
                onLanguageServerDiagnostics: (
                    callback: typeof diagnosticsListener,
                ) => {
                    diagnosticsListener = callback;
                    return () => {
                        diagnosticsListener = null;
                    };
                },
                onLanguageServerLog: (callback: typeof logListener) => {
                    logListener = callback;
                    return () => {
                        logListener = null;
                    };
                },
                getLanguageServerStatus,
                getWorkspaceLanguageServerStatus,
                startLanguageServers,
                startLanguageServerForLanguage,
                stopLanguageServers,
                refreshLanguageServerDiagnostics,
                listManagedLanguageTools,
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

    const sendRequest = async (request: LanguagesApiHostRequest) => {
        if (!listener) throw new Error("Expected a languages API listener.");
        await act(async () => {
            listener?.(request);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
        });
        return reportResult.mock.calls.at(-1)?.[1] as
            | LanguagesApiHostResult
            | undefined;
    };

    it("lists tools and opens Language Tools without a workspace", async () => {
        const setLanguageToolsOpen = vi.fn();
        act(() =>
            root.render(
                <Harness
                    folderPath={null}
                    setLanguageToolsOpen={setLanguageToolsOpen}
                    workspaceTrusted={false}
                />,
            ),
        );

        await sendRequest({ requestId: "tools-1", operation: "listTools" });
        expect(reportResult).toHaveBeenLastCalledWith("tools-1", {
            ok: true,
            message: "Listed language tools.",
            tools: [TOOL],
        });

        await sendRequest({
            requestId: "open-1",
            operation: "openLanguageTools",
        });
        expect(setLanguageToolsOpen).toHaveBeenCalledWith(true);
        expect(reportResult).toHaveBeenLastCalledWith("open-1", {
            ok: true,
            message: "Opened Language Tools.",
        });
    });

    it("routes server status, lifecycle, and diagnostics refreshes", async () => {
        act(() => root.render(<Harness />));

        await sendRequest({
            requestId: "servers-1",
            operation: "getServers",
            request: {},
        });
        expect(getLanguageServerStatus).toHaveBeenCalledWith("/workspace");
        expect(reportResult).toHaveBeenLastCalledWith("servers-1", {
            ok: true,
            message: "Listed language servers.",
            servers: [SERVER],
        });

        await sendRequest({
            requestId: "servers-2",
            operation: "getServers",
            request: { languageId: "typescript" },
        });
        expect(getWorkspaceLanguageServerStatus).toHaveBeenCalledWith(
            "/workspace",
            "typescript",
        );

        await sendRequest({
            requestId: "start-1",
            operation: "start",
            request: {},
        });
        expect(startLanguageServers).toHaveBeenCalledWith("/workspace");
        expect(reportResult).toHaveBeenLastCalledWith("start-1", {
            ok: true,
            message: "Started language servers.",
            servers: [SERVER],
        });

        await sendRequest({
            requestId: "start-2",
            operation: "start",
            request: { languageId: "typescript" },
        });
        expect(startLanguageServerForLanguage).toHaveBeenCalledWith({
            folderPath: "/workspace",
            languageId: "typescript",
        });

        await sendRequest({
            requestId: "stop-1",
            operation: "stop",
            request: {},
        });
        expect(stopLanguageServers).toHaveBeenCalledWith("/workspace");

        await sendRequest({
            requestId: "refresh-1",
            operation: "refreshDiagnostics",
            request: {},
        });
        expect(refreshLanguageServerDiagnostics).toHaveBeenCalledWith(
            "/workspace",
        );
        expect(reportResult).toHaveBeenLastCalledWith("refresh-1", {
            ok: true,
            message: "Refreshed diagnostics.",
            serverIds: ["typescript"],
        });
    });

    it("forwards mapped diagnostics and log events", () => {
        act(() => root.render(<Harness />));
        diagnosticsListener?.({
            folderPath: "/workspace",
            filePath: "/workspace/index.ts",
            serverId: "typescript",
            diagnostics: [
                {
                    id: "diag-1",
                    path: "/workspace/index.ts",
                    message: "Type error",
                    line: 2,
                    column: 1,
                    severity: "error",
                    source: "typescript",
                },
            ],
        });
        logListener?.({
            folderPath: "/workspace",
            serverId: "typescript",
            level: "info",
            message: "Indexed workspace.",
        });
        expect(reportEvent).toHaveBeenNthCalledWith(1, {
            event: "diagnostics",
            payload: {
                rootPath: "/workspace",
                filePath: "/workspace/index.ts",
                serverId: "typescript",
                diagnostics: [
                    {
                        id: "diag-1",
                        path: "/workspace/index.ts",
                        message: "Type error",
                        line: 2,
                        column: 1,
                        severity: "error",
                        source: "typescript",
                    },
                ],
            },
        });
        expect(reportEvent).toHaveBeenNthCalledWith(2, {
            event: "log",
            payload: {
                rootPath: "/workspace",
                serverId: "typescript",
                level: "info",
                message: "Indexed workspace.",
            },
        });
    });

    it("rejects untrusted workspaces and out-of-workspace roots", async () => {
        act(() => root.render(<Harness workspaceTrusted={false} />));
        await sendRequest({
            requestId: "untrusted-1",
            operation: "getServers",
            request: {},
        });
        expect(reportResult).toHaveBeenLastCalledWith("untrusted-1", {
            ok: false,
            message: "Languages are disabled until this workspace is trusted.",
        });

        act(() => root.render(<Harness />));
        await sendRequest({
            requestId: "outside-1",
            operation: "start",
            request: { rootPath: "/outside" },
        });
        expect(startLanguageServers).not.toHaveBeenCalled();
        expect(reportResult).toHaveBeenLastCalledWith("outside-1", {
            ok: false,
            message: "The requested root is not an open workspace root.",
        });
    });
});
