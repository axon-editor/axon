/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { act, useEffect, useState } from "react";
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
import type { Layout } from "@axon-editor/renderer/features/editor/lib/layout/types";
import { createPaneNode } from "@axon-editor/renderer/features/editor/lib/layout/tree/layoutTree";
import type {
    TabsHostRequest,
    TabsHostResult,
} from "@axon-editor/shared/tabs/tabs";
import { useTabsController } from "./useTabsController";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const createLayout = (): Layout => ({
    activePaneId: "pane-main",
    root: createPaneNode("pane-main"),
    maximizedPaneId: null,
    panes: [
        {
            id: "pane-main",
            openTabs: ["/workspace/README.md"],
            activeFile: "/workspace/README.md",
            dirtyFiles: {},
            pinnedTabs: [],
        },
    ],
});

interface HarnessProps {
    initialLayout: Layout;
    folderPath?: string | null;
    requireTrustedWorkspace?: (feature: string) => boolean;
    saveFileFromModel?: (filePath: string) => Promise<boolean>;
    onLayout?: (layout: Layout) => void;
}

const Harness = ({
    initialLayout,
    folderPath = "/workspace",
    requireTrustedWorkspace = () => true,
    saveFileFromModel = async () => true,
    onLayout,
}: HarnessProps) => {
    const [layout, setLayout] = useState(initialLayout);
    useEffect(() => {
        // Expose the rendered layout so tests can assert that the hook mutated
        // layout through the normal React state path.
        onLayout?.(layout);
    }, [layout, onLayout]);
    useTabsController({
        appendOutput: vi.fn(),
        folderPath,
        handleOpenNavigationTarget: vi.fn(),
        layout,
        requireTrustedWorkspace,
        saveFileFromModel,
        setLayout,
    });
    return null;
};

describe("useTabsController", () => {
    let container: HTMLDivElement;
    let root: Root;
    let listener: ((request: TabsHostRequest) => void) | null;
    let reportTabsHostResult: ReturnType<typeof vi.fn>;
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
        reportTabsHostResult = vi.fn();
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: {
                onTabsHostRequest: (
                    callback: (request: TabsHostRequest) => void,
                ) => {
                    listener = callback;
                    return () => {
                        listener = null;
                    };
                },
                reportTabsHostResult,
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

    const sendRequest = async (request: TabsHostRequest) => {
        if (!listener) throw new Error("Expected a tabs host listener.");
        await act(async () => {
            listener?.(request);
            await Promise.resolve();
        });
        return reportTabsHostResult.mock.calls.at(-1)?.[1] as
            | TabsHostResult
            | undefined;
    };

    it("opens a workspace-relative file in the active pane", async () => {
        const initialLayout = createLayout();
        let latestLayout = initialLayout;
        act(() =>
            root.render(
                <Harness
                    initialLayout={initialLayout}
                    onLayout={(layout) => {
                        latestLayout = layout;
                    }}
                />,
            ),
        );

        const result = await sendRequest({
            requestId: "request-1",
            operation: "openFile",
            request: { path: "src/app.ts" },
        });

        expect(result).toEqual({
            ok: true,
            message: "Opened /workspace/src/app.ts.",
            tab: expect.objectContaining({
                path: "/workspace/src/app.ts",
                filePath: "/workspace/src/app.ts",
                title: "app.ts",
                active: true,
            }),
        });
        expect(latestLayout.panes[0].openTabs).toContain(
            "/workspace/src/app.ts",
        );
        expect(reportTabsHostResult).toHaveBeenCalledWith(
            "request-1",
            expect.objectContaining({ ok: true }),
        );
    });

    it("lists tabs and reports the active tab", async () => {
        act(() => root.render(<Harness initialLayout={createLayout()} />));

        const listed = await sendRequest({
            requestId: "request-list",
            operation: "list",
        });
        expect(listed?.tabs).toHaveLength(1);
        expect(listed?.tabs?.[0].path).toBe("/workspace/README.md");

        const active = await sendRequest({
            requestId: "request-active",
            operation: "getActive",
        });
        expect(active?.active?.path).toBe("/workspace/README.md");
    });

    it("closes an open tab and rejects missing paths", async () => {
        const initialLayout = createLayout();
        let latestLayout = initialLayout;
        act(() =>
            root.render(
                <Harness
                    initialLayout={initialLayout}
                    onLayout={(layout) => {
                        latestLayout = layout;
                    }}
                />,
            ),
        );

        const closed = await sendRequest({
            requestId: "request-close",
            operation: "close",
            request: { path: "/workspace/README.md" },
        });
        expect(closed).toEqual({
            ok: true,
            message: "Closed /workspace/README.md.",
        });
        expect(latestLayout.panes[0].openTabs).not.toContain(
            "/workspace/README.md",
        );

        const missing = await sendRequest({
            requestId: "request-missing",
            operation: "close",
            request: { path: "/workspace/missing.ts" },
        });
        expect(missing?.ok).toBe(false);
    });

    it("rejects virtual tab URIs and untrusted workspaces for openFile", async () => {
        const requireTrustedWorkspace = vi.fn(() => false);
        act(() =>
            root.render(
                <Harness
                    initialLayout={createLayout()}
                    requireTrustedWorkspace={requireTrustedWorkspace}
                />,
            ),
        );

        const virtualResult = await sendRequest({
            requestId: "request-virtual",
            operation: "openFile",
            request: { path: "axon://workbench/problems" },
        });
        expect(virtualResult?.ok).toBe(false);
        expect(requireTrustedWorkspace).not.toHaveBeenCalled();

        const untrustedResult = await sendRequest({
            requestId: "request-untrusted",
            operation: "openFile",
            request: { path: "src/app.ts" },
        });
        expect(untrustedResult).toEqual({
            ok: false,
            message: "Tabs are disabled until this workspace is trusted.",
        });
        expect(requireTrustedWorkspace).toHaveBeenCalledWith("Tabs");
    });
});
