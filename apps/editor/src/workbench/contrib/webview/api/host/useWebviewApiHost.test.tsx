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
    WebviewApiHostRequest,
    WebviewApiHostResult,
} from "@axon-editor/shared/webview/extensionApi/webviewApi";
import { useWebviewApiHost } from "./useWebviewApiHost";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const EXTENSION_ID = "axon.snake";

interface HarnessProps {
    handleOpenExtensionWebview?: (extensionId: string) => void;
}

const Harness = ({
    handleOpenExtensionWebview = () => undefined,
}: HarnessProps) => {
    useWebviewApiHost({ handleOpenExtensionWebview });
    return null;
};

describe("useWebviewApiHost", () => {
    let container: HTMLDivElement;
    let root: Root;
    let listener: ((request: WebviewApiHostRequest) => void) | null;
    let reportResult: ReturnType<typeof vi.fn>;
    let getExtensionWebviewTarget: ReturnType<typeof vi.fn>;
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
        getExtensionWebviewTarget = vi.fn(async (extensionId: string) => ({
            ok: true,
            target: {
                extensionId,
                rootPath: "/extensions/snake/webview",
                serverId: "webview-1",
                url: "http://127.0.0.1:1/token/index.html",
            },
        }));
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: {
                onWebviewApiRequest: (
                    callback: (request: WebviewApiHostRequest) => void,
                ) => {
                    listener = callback;
                    return () => {
                        listener = null;
                    };
                },
                reportWebviewApiResult: reportResult,
                getExtensionWebviewTarget,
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

    const sendRequest = async (request: WebviewApiHostRequest) => {
        if (!listener) throw new Error("Expected a webview API listener.");
        await act(async () => {
            listener?.(request);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
        });
        return reportResult.mock.calls.at(-1)?.[1] as
            | WebviewApiHostResult
            | undefined;
    };

    it("verifies the target and opens the existing webview tab", async () => {
        const handleOpenExtensionWebview = vi.fn();
        act(() =>
            root.render(
                <Harness
                    handleOpenExtensionWebview={handleOpenExtensionWebview}
                />,
            ),
        );

        await sendRequest({
            requestId: "open-1",
            operation: "open",
            extensionId: ` ${EXTENSION_ID} `,
        });
        expect(getExtensionWebviewTarget).toHaveBeenCalledWith(EXTENSION_ID);
        expect(handleOpenExtensionWebview).toHaveBeenCalledWith(EXTENSION_ID);
        expect(reportResult).toHaveBeenLastCalledWith("open-1", {
            ok: true,
            message: "Opened extension webview.",
        });
    });

    it("reports missing targets without opening a tab", async () => {
        const handleOpenExtensionWebview = vi.fn();
        getExtensionWebviewTarget.mockResolvedValueOnce({
            ok: false,
            message: `Extension "${EXTENSION_ID}" is not enabled.`,
        });
        act(() =>
            root.render(
                <Harness
                    handleOpenExtensionWebview={handleOpenExtensionWebview}
                />,
            ),
        );

        await sendRequest({
            requestId: "open-1",
            operation: "open",
            extensionId: EXTENSION_ID,
        });
        expect(handleOpenExtensionWebview).not.toHaveBeenCalled();
        expect(reportResult).toHaveBeenLastCalledWith("open-1", {
            ok: false,
            message: `Extension "${EXTENSION_ID}" is not enabled.`,
        });

        getExtensionWebviewTarget.mockResolvedValueOnce({
            ok: true,
            target: null,
        });
        await sendRequest({
            requestId: "open-2",
            operation: "open",
            extensionId: EXTENSION_ID,
        });
        expect(reportResult).toHaveBeenLastCalledWith("open-2", {
            ok: false,
            message: "Extension webview is not available.",
        });
    });

    it("rejects empty ids and formats invoke errors", async () => {
        const handleOpenExtensionWebview = vi.fn();
        getExtensionWebviewTarget.mockRejectedValueOnce(
            new Error(
                "Error invoking remote method 'extensions:getWebviewTarget': Error: target failed",
            ),
        );
        act(() =>
            root.render(
                <Harness
                    handleOpenExtensionWebview={handleOpenExtensionWebview}
                />,
            ),
        );

        await sendRequest({
            requestId: "open-1",
            operation: "open",
            extensionId: "  ",
        });
        expect(getExtensionWebviewTarget).not.toHaveBeenCalled();
        expect(reportResult).toHaveBeenLastCalledWith("open-1", {
            ok: false,
            message: "Extension id is required.",
        });

        await sendRequest({
            requestId: "open-2",
            operation: "open",
            extensionId: EXTENSION_ID,
        });
        expect(reportResult).toHaveBeenLastCalledWith("open-2", {
            ok: false,
            message: "target failed",
        });
    });
});
