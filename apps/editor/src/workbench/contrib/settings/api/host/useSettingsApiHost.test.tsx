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
import {
    DEFAULT_SETTINGS,
    normalizeSettings,
    type AxonSettings,
} from "@axon-editor/shared/core/settings";
import type {
    SettingsApiHostRequest,
    SettingsApiHostResult,
} from "@axon-editor/shared/core/extensionApi/settingsApi";
import { useSettingsApiHost } from "./useSettingsApiHost";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const ROOTS = [{ path: "/workspace" }];

interface HarnessProps {
    folderPath?: string | null;
    handleOpenSettingsTab?: () => void;
    handleSettingsPreview?: (settings: AxonSettings) => void;
    workspaceTrusted?: boolean;
}

const Harness = ({
    folderPath = "/workspace",
    handleOpenSettingsTab = () => undefined,
    handleSettingsPreview = () => undefined,
    workspaceTrusted = true,
}: HarnessProps) => {
    useSettingsApiHost({
        folderPath,
        handleOpenSettingsTab,
        handleSettingsPreview,
        workspaceRoots: ROOTS,
        workspaceTrusted,
    });
    return null;
};

describe("useSettingsApiHost", () => {
    let container: HTMLDivElement;
    let root: Root;
    let listener: ((request: SettingsApiHostRequest) => void) | null;
    let changedListener: ((settings: AxonSettings) => void) | null;
    let reportResult: ReturnType<typeof vi.fn>;
    let reportEvent: ReturnType<typeof vi.fn>;
    let getSettings: ReturnType<typeof vi.fn>;
    let updateSettings: ReturnType<typeof vi.fn>;
    let previewSettings: ReturnType<typeof vi.fn>;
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
        changedListener = null;
        reportResult = vi.fn();
        reportEvent = vi.fn();
        getSettings = vi.fn(async () => normalizeSettings(DEFAULT_SETTINGS));
        updateSettings = vi.fn(async (next: AxonSettings) =>
            normalizeSettings(next),
        );
        previewSettings = vi.fn(async () => undefined);
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: {
                onSettingsApiRequest: (
                    callback: (request: SettingsApiHostRequest) => void,
                ) => {
                    listener = callback;
                    return () => {
                        listener = null;
                    };
                },
                reportSettingsApiResult: reportResult,
                reportSettingsApiEvent: reportEvent,
                onSettingsChanged: (callback: (settings: AxonSettings) => void) => {
                    changedListener = callback;
                    return () => {
                        changedListener = null;
                    };
                },
                getSettings,
                updateSettings,
                previewSettings,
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

    const sendRequest = async (request: SettingsApiHostRequest) => {
        if (!listener) throw new Error("Expected a settings API listener.");
        await act(async () => {
            listener?.(request);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
        });
        return reportResult.mock.calls.at(-1)?.[1] as
            | SettingsApiHostResult
            | undefined;
    };

    it("reads full settings, nested keys, and defaults", async () => {
        act(() => root.render(<Harness />));

        await sendRequest({
            requestId: "get-all",
            operation: "get",
            request: {},
        });
        const all = reportResult.mock.calls.at(-1)?.[1] as SettingsApiHostResult;
        expect(all.ok).toBe(true);
        expect(all.settings?.editor.fontSize).toBe(14);

        await sendRequest({
            requestId: "get-key",
            operation: "get",
            request: { key: "editor.themeId" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("get-key", {
            ok: true,
            message: "Read setting editor.themeId.",
            value: DEFAULT_SETTINGS.editor.themeId,
        });

        await sendRequest({
            requestId: "defaults",
            operation: "getDefaults",
            request: {},
        });
        const defaults = reportResult.mock.calls.at(-1)?.[1] as SettingsApiHostResult;
        expect(defaults.defaults?.editor.fontSize).toBe(14);

        await sendRequest({
            requestId: "default-key",
            operation: "getDefaults",
            request: { key: "editor.fontSize" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("default-key", {
            ok: true,
            message: "Read default setting editor.fontSize.",
            value: 14,
        });
    });

    it("saves set, update, and reset operations through updateSettings", async () => {
        const handleSettingsPreview = vi.fn();
        act(() =>
            root.render(
                <Harness handleSettingsPreview={handleSettingsPreview} />,
            ),
        );

        await sendRequest({
            requestId: "set-1",
            operation: "set",
            request: { key: "editor.fontSize", value: 16 },
        });
        expect(updateSettings).toHaveBeenCalledWith(
            expect.objectContaining({
                editor: expect.objectContaining({ fontSize: 16 }),
            }),
            "/workspace",
        );
        const setResult = reportResult.mock.calls.at(-1)?.[1] as SettingsApiHostResult;
        expect(setResult.ok).toBe(true);
        expect(setResult.settings?.editor.fontSize).toBe(16);
        expect(handleSettingsPreview).toHaveBeenCalled();
        expect(reportEvent).toHaveBeenLastCalledWith({
            event: "settings-changed",
            payload: expect.objectContaining({
                rootPath: "/workspace",
                changedKeys: ["editor.fontSize"],
            }),
        });

        await sendRequest({
            requestId: "update-1",
            operation: "update",
            request: {
                patch: {
                    editor: { themeId: "catppuccin-mocha" },
                    terminal: { commandSuggestions: false },
                },
            },
        });
        const updateResult = reportResult.mock.calls.at(-1)?.[1] as SettingsApiHostResult;
        expect(updateResult.settings?.editor.themeId).toBe("catppuccin-mocha");
        expect(updateResult.settings?.terminal.commandSuggestions).toBe(false);

        await sendRequest({
            requestId: "reset-1",
            operation: "reset",
            request: { keys: ["editor.fontSize"] },
        });
        const resetResult = reportResult.mock.calls.at(-1)?.[1] as SettingsApiHostResult;
        expect(resetResult.settings?.editor.fontSize).toBe(14);
    });

    it("previews drafts locally and broadcasts them before clearing", async () => {
        const handleSettingsPreview = vi.fn();
        act(() =>
            root.render(
                <Harness handleSettingsPreview={handleSettingsPreview} />,
            ),
        );

        await sendRequest({
            requestId: "preview-1",
            operation: "preview",
            request: {
                patch: { editor: { themeId: "catppuccin-mocha" } },
            },
        });
        const previewed = handleSettingsPreview.mock.calls.at(-1)?.[0] as AxonSettings;
        expect(previewed.editor.themeId).toBe("catppuccin-mocha");
        expect(previewSettings).toHaveBeenCalledWith(previewed);

        await sendRequest({
            requestId: "clear-1",
            operation: "clearPreview",
        });
        const restored = handleSettingsPreview.mock.calls.at(-1)?.[0] as AxonSettings;
        expect(restored.editor.themeId).toBe(DEFAULT_SETTINGS.editor.themeId);
        expect(getSettings).toHaveBeenCalledWith("/workspace");
        expect(reportResult).toHaveBeenLastCalledWith("clear-1", {
            ok: true,
            message: "Cleared settings preview.",
            settings: expect.any(Object),
        });
    });

    it("opens Settings and forwards external saved changes", async () => {
        const handleOpenSettingsTab = vi.fn();
        act(() =>
            root.render(
                <Harness handleOpenSettingsTab={handleOpenSettingsTab} />,
            ),
        );

        await sendRequest({ requestId: "open-1", operation: "open" });
        expect(handleOpenSettingsTab).toHaveBeenCalled();
        expect(reportResult).toHaveBeenLastCalledWith("open-1", {
            ok: true,
            message: "Opened Settings.",
        });

        await sendRequest({
            requestId: "prime-1",
            operation: "get",
            request: {},
        });
        const next = normalizeSettings({
            ...DEFAULT_SETTINGS,
            editor: { ...DEFAULT_SETTINGS.editor, fontSize: 18 },
        });
        changedListener?.(next);
        expect(reportEvent).toHaveBeenLastCalledWith({
            event: "settings-changed",
            payload: {
                rootPath: "/workspace",
                settings: next,
                changedKeys: ["editor.fontSize"],
            },
        });
    });

    it("rejects untrusted writes, unknown keys, and invalid roots", async () => {
        act(() => root.render(<Harness workspaceTrusted={false} />));
        await sendRequest({
            requestId: "untrusted-1",
            operation: "set",
            request: { key: "editor.fontSize", value: 16 },
        });
        expect(reportResult).toHaveBeenLastCalledWith("untrusted-1", {
            ok: false,
            message:
                "Settings updates are disabled until this workspace is trusted.",
        });
        expect(updateSettings).not.toHaveBeenCalled();

        act(() => root.render(<Harness />));
        await sendRequest({
            requestId: "unknown-1",
            operation: "set",
            request: { key: "editor.unknown", value: true },
        });
        expect(reportResult).toHaveBeenLastCalledWith("unknown-1", {
            ok: false,
            message: 'No setting matches "editor.unknown".',
        });

        await sendRequest({
            requestId: "outside-1",
            operation: "get",
            request: { rootPath: "/outside" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("outside-1", {
            ok: false,
            message: "The requested root is not an open workspace root.",
        });
    });
});
