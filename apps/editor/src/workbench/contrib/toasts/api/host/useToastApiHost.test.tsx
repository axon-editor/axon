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
    ToastApiHostRequest,
    ToastApiHostResult,
} from "@axon-editor/shared/toast/extensionApi/toastApi";
import { clearToasts, getToastSnapshot } from "../../state/toastStore";
import { useToastApiHost } from "./useToastApiHost";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const EXTENSION_ID = "axon.test.toasts";
const SCOPED_ID = "extension:axon.test.toasts:scan";

const Harness = () => {
    useToastApiHost();
    return null;
};

describe("useToastApiHost", () => {
    let container: HTMLDivElement;
    let root: Root;
    let listener: ((request: ToastApiHostRequest) => void) | null;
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
        clearToasts();
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: {
                onToastApiRequest: (
                    callback: (request: ToastApiHostRequest) => void,
                ) => {
                    listener = callback;
                    return () => {
                        listener = null;
                    };
                },
                reportToastApiResult: reportResult,
            },
        });
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
        clearToasts();
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: originalAxon,
        });
    });

    const sendRequest = async (request: ToastApiHostRequest) => {
        if (!listener) throw new Error("Expected a toast API listener.");
        await act(async () => {
            listener?.(request);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
        });
        return reportResult.mock.calls.at(-1)?.[1] as
            | ToastApiHostResult
            | undefined;
    };

    it("shows extension toasts with the scoped id and dismisses them", async () => {
        act(() => root.render(<Harness />));

        await sendRequest({
            requestId: "show-1",
            operation: "show",
            extensionId: EXTENSION_ID,
            request: {
                id: SCOPED_ID,
                level: "success",
                title: "Indexed",
                message: "Indexed 42 files.",
                durationMs: 4_000,
                image: { url: "https://cdn.example.com/thumb.png" },
            },
        });
        expect(getToastSnapshot()).toMatchObject([
            {
                id: SCOPED_ID,
                level: "success",
                title: "Indexed",
                message: "Indexed 42 files.",
                durationMs: 4_000,
                image: { url: "https://cdn.example.com/thumb.png" },
            },
        ]);
        expect(reportResult).toHaveBeenLastCalledWith("show-1", {
            ok: true,
            message: "Showed toast.",
        });

        await sendRequest({
            requestId: "dismiss-1",
            operation: "dismiss",
            extensionId: EXTENSION_ID,
            request: { id: SCOPED_ID },
        });
        expect(getToastSnapshot()).toEqual([]);
        expect(reportResult).toHaveBeenLastCalledWith("dismiss-1", {
            ok: true,
            message: "Dismissed toast.",
        });
    });

    it("rejects malformed host requests explicitly", async () => {
        act(() => root.render(<Harness />));

        await sendRequest({
            requestId: "show-bad-extension",
            operation: "show",
            extensionId: "   ",
            request: {
                id: SCOPED_ID,
                level: "info",
                message: "Hello.",
                durationMs: 4_000,
            },
        });
        expect(reportResult).toHaveBeenLastCalledWith(
            "show-bad-extension",
            {
                ok: false,
                message: "Extension id is required.",
            },
        );

        await sendRequest({
            requestId: "show-bad-message",
            operation: "show",
            extensionId: EXTENSION_ID,
            request: {
                id: SCOPED_ID,
                level: "info",
                message: "   ",
                durationMs: 4_000,
            },
        });
        expect(reportResult).toHaveBeenLastCalledWith("show-bad-message", {
            ok: false,
            message: "Toast message is required.",
        });

        await sendRequest({
            requestId: "dismiss-bad-id",
            operation: "dismiss",
            extensionId: EXTENSION_ID,
            request: { id: "  " },
        });
        expect(reportResult).toHaveBeenLastCalledWith("dismiss-bad-id", {
            ok: false,
            message: "Toast id is required.",
        });
        expect(getToastSnapshot()).toEqual([]);
    });
});
