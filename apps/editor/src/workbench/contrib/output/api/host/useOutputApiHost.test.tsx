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
import type { OutputEntry, OutputLevel } from "@axon/output-api";
import type {
    OutputApiHostRequest,
    OutputApiHostResult,
} from "@axon-editor/shared/output/extensionApi/outputApi";
import { useOutputApiHost } from "./useOutputApiHost";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const EXTENSION_ID = "axon.test.output";
const ENTRY: OutputEntry = {
    id: 1,
    time: "12:00:00",
    level: "info",
    source: "workspace",
    message: "Refreshed file tree.",
};
const SECOND_ENTRY: OutputEntry = {
    id: 2,
    time: "12:00:01",
    level: "success",
    source: "task",
    message: "Starting npm test.",
};

interface HarnessProps {
    appendOutput?: (
        source: string,
        message: string,
        level?: OutputLevel,
    ) => void;
    outputEntries?: OutputEntry[];
    setBottomPanelOpen?: (open: boolean) => void;
    setBottomPanelTab?: (tab: "output") => void;
    setTerminalOpen?: (open: boolean) => void;
}

const Harness = ({
    appendOutput = () => undefined,
    outputEntries = [ENTRY, SECOND_ENTRY],
    setBottomPanelOpen = () => undefined,
    setBottomPanelTab = () => undefined,
    setTerminalOpen = () => undefined,
}: HarnessProps) => {
    useOutputApiHost({
        appendOutput,
        outputEntries,
        setBottomPanelOpen,
        setBottomPanelTab,
        setTerminalOpen,
    });
    return null;
};

describe("useOutputApiHost", () => {
    let container: HTMLDivElement;
    let root: Root;
    let listener: ((request: OutputApiHostRequest) => void) | null;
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
                onOutputApiRequest: (
                    callback: (request: OutputApiHostRequest) => void,
                ) => {
                    listener = callback;
                    return () => {
                        listener = null;
                    };
                },
                reportOutputApiResult: reportResult,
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

    const sendRequest = async (request: OutputApiHostRequest) => {
        if (!listener) throw new Error("Expected an output API listener.");
        await act(async () => {
            listener?.(request);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
        });
        return reportResult.mock.calls.at(-1)?.[1] as
            | OutputApiHostResult
            | undefined;
    };

    it("appends entries with the pinned extension source", async () => {
        const appendOutput = vi.fn<
            (source: string, message: string, level?: OutputLevel) => void
        >();
        act(() => root.render(<Harness appendOutput={appendOutput} />));

        await sendRequest({
            requestId: "append-1",
            operation: "append",
            extensionId: ` ${EXTENSION_ID} `,
            request: { message: "Indexed workspace.", level: "success" },
        });
        expect(appendOutput).toHaveBeenCalledWith(
            EXTENSION_ID,
            "Indexed workspace.",
            "success",
        );
        expect(reportResult).toHaveBeenLastCalledWith("append-1", {
            ok: true,
            message: "Appended output entry.",
        });

        await sendRequest({
            requestId: "append-2",
            operation: "append",
            extensionId: EXTENSION_ID,
            request: { message: "Default level." },
        });
        expect(appendOutput).toHaveBeenLastCalledWith(
            EXTENSION_ID,
            "Default level.",
            "info",
        );
    });

    it("returns bounded snapshots of current output entries", async () => {
        act(() => root.render(<Harness />));

        await sendRequest({
            requestId: "get-all",
            operation: "get",
            request: {},
        });
        expect(reportResult).toHaveBeenLastCalledWith("get-all", {
            ok: true,
            message: "Read output entries.",
            entries: [ENTRY, SECOND_ENTRY],
        });

        await sendRequest({
            requestId: "get-limit",
            operation: "get",
            request: { limit: 1 },
        });
        expect(reportResult).toHaveBeenLastCalledWith("get-limit", {
            ok: true,
            message: "Read output entries.",
            entries: [SECOND_ENTRY],
        });
    });

    it("opens the existing Output panel and rejects empty append sources", async () => {
        const appendOutput = vi.fn<
            (source: string, message: string, level?: OutputLevel) => void
        >();
        const setBottomPanelOpen = vi.fn<(open: boolean) => void>();
        const setBottomPanelTab = vi.fn<(tab: "output") => void>();
        const setTerminalOpen = vi.fn<(open: boolean) => void>();
        act(() =>
            root.render(
                <Harness
                    appendOutput={appendOutput}
                    setBottomPanelOpen={setBottomPanelOpen}
                    setBottomPanelTab={setBottomPanelTab}
                    setTerminalOpen={setTerminalOpen}
                />,
            ),
        );

        await sendRequest({
            requestId: "open-1",
            operation: "open",
        });
        expect(setBottomPanelTab).toHaveBeenCalledWith("output");
        expect(setBottomPanelOpen).toHaveBeenCalledWith(true);
        expect(setTerminalOpen).toHaveBeenCalledWith(false);
        expect(reportResult).toHaveBeenLastCalledWith("open-1", {
            ok: true,
            message: "Opened Output panel.",
        });

        await sendRequest({
            requestId: "append-empty-source",
            operation: "append",
            extensionId: "",
            request: { message: "Hello" },
        });
        expect(appendOutput).not.toHaveBeenCalled();
        expect(reportResult).toHaveBeenLastCalledWith(
            "append-empty-source",
            {
                ok: false,
                message: "Extension id is required.",
            },
        );

        await sendRequest({
            requestId: "append-empty-message",
            operation: "append",
            extensionId: EXTENSION_ID,
            request: { message: "   " },
        });
        expect(appendOutput).not.toHaveBeenCalled();
        expect(reportResult).toHaveBeenLastCalledWith(
            "append-empty-message",
            {
                ok: false,
                message: "Output message is required.",
            },
        );
    });
});
