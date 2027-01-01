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
import { clearToasts, getToastSnapshot, showToast } from "../../state/toastStore";
import ToastViewport from "../viewport/ToastViewport";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const getButtons = (container: HTMLDivElement) =>
    Array.from(container.querySelectorAll("button"));

describe("ToastViewport", () => {
    let container: HTMLDivElement;
    let root: Root;
    let originalAxon: unknown;
    let openExternalLink: ReturnType<typeof vi.fn>;
    let openToastMarkdown: ReturnType<typeof vi.fn>;

    beforeAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    });

    afterAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    });

    beforeEach(() => {
        originalAxon = window.axon;
        openExternalLink = vi.fn(async () => undefined);
        openToastMarkdown = vi.fn(async () => ({
            ok: true,
            message: "Opened Markdown preview.",
        }));
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: { openExternalLink, openToastMarkdown },
        });
        clearToasts();
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
        clearToasts();
        vi.useRealTimers();
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: originalAxon,
        });
    });

    const renderViewport = () => {
        act(() => root.render(<ToastViewport />));
    };

    it("dismisses on primary click and keeps the close button separate", () => {
        renderViewport();
        act(() => {
            showToast({
                id: "plain",
                message: "Saved.",
                image: {
                    url: "https://cdn.example.com/thumb.png",
                    alt: "Thumbnail",
                },
            });
        });

        expect(
            container.querySelector('[role="region"]')?.getAttribute(
                "aria-label",
            ),
        ).toBe("Notifications");
        const image = container.querySelector("img");
        expect(image?.getAttribute("src")).toBe(
            "https://cdn.example.com/thumb.png",
        );
        expect(image?.getAttribute("alt")).toBe("Thumbnail");

        const [primary, close] = getButtons(container);
        expect(primary.tagName).toBe("BUTTON");
        expect(primary.contains(close)).toBe(false);
        expect(close.getAttribute("aria-label")).toBe("Dismiss notification");

        act(() => primary.click());
        expect(getToastSnapshot()).toEqual([]);

        act(() => {
            showToast({ id: "second", message: "Second." });
        });
        act(() => getButtons(container)[1].click());
        expect(getToastSnapshot()).toEqual([]);
    });

    it("runs link and Markdown actions then dismisses", async () => {
        renderViewport();
        act(() => {
            showToast({
                id: "link",
                message: "Docs updated.",
                action: {
                    type: "link",
                    label: "Open docs",
                    url: "https://axon.dev/docs",
                },
            });
        });

        const linkButton = getButtons(container)[0];
        expect(linkButton.getAttribute("aria-label")).toContain("Open docs");
        await act(async () => {
            linkButton.click();
            await Promise.resolve();
        });
        expect(openExternalLink).toHaveBeenCalledWith(
            "https://axon.dev/docs",
        );
        expect(getToastSnapshot()).toEqual([]);

        act(() => {
            showToast({
                id: "markdown",
                message: "Release ready.",
                action: {
                    type: "openMarkdown",
                    label: "View notes",
                    url: "https://raw.githubusercontent.com/a/b.md",
                    title: "Notes",
                },
            });
        });
        await act(async () => {
            getButtons(container)[0].click();
            await Promise.resolve();
        });
        expect(openToastMarkdown).toHaveBeenCalledWith({
            url: "https://raw.githubusercontent.com/a/b.md",
            title: "Notes",
        });
        expect(getToastSnapshot()).toEqual([]);
    });

    it("surfaces action failures as an error toast", async () => {
        renderViewport();
        openExternalLink.mockRejectedValueOnce(new Error("Network blocked"));
        act(() => {
            showToast({
                id: "failing",
                message: "Docs updated.",
                durationMs: 4_000,
                action: {
                    type: "link",
                    label: "Open docs",
                    url: "https://axon.dev/docs",
                },
            });
        });

        await act(async () => {
            getButtons(container)[0].click();
            await Promise.resolve();
            await Promise.resolve();
        });

        expect(getToastSnapshot()).toMatchObject([
            {
                level: "error",
                title: "Action failed",
                message: "Network blocked",
            },
        ]);
    });

    it("auto-dismisses and pauses while focused or hovered", () => {
        vi.useFakeTimers();
        renderViewport();
        act(() => {
            showToast({
                id: "timed",
                message: "Timed toast.",
                durationMs: 4_000,
            });
        });

        const primary = getButtons(container)[0];
        act(() => {
            vi.advanceTimersByTime(2_000);
        });
        expect(getToastSnapshot()).toHaveLength(1);

        act(() => {
            primary.focus();
        });
        act(() => {
            vi.advanceTimersByTime(5_000);
        });
        expect(getToastSnapshot()).toHaveLength(1);

        act(() => {
            primary.blur();
        });
        act(() => {
            vi.advanceTimersByTime(1_999);
        });
        expect(getToastSnapshot()).toHaveLength(1);
        act(() => {
            vi.advanceTimersByTime(1);
        });
        expect(getToastSnapshot()).toEqual([]);
    });

    it("pauses while hovered and resumes on pointer leave", () => {
        vi.useFakeTimers();
        renderViewport();
        act(() => {
            showToast({
                id: "hovered",
                message: "Hover toast.",
                durationMs: 4_000,
            });
        });

        const primary = getButtons(container)[0];
        act(() => {
            vi.advanceTimersByTime(1_000);
            primary.dispatchEvent(
                new MouseEvent("mouseover", {
                    bubbles: true,
                    relatedTarget: document.body,
                }),
            );
        });
        act(() => {
            vi.advanceTimersByTime(5_000);
        });
        expect(getToastSnapshot()).toHaveLength(1);

        act(() => {
            primary.dispatchEvent(
                new MouseEvent("mouseout", {
                    bubbles: true,
                    relatedTarget: document.body,
                }),
            );
        });
        act(() => {
            vi.advanceTimersByTime(3_000);
        });
        expect(getToastSnapshot()).toEqual([]);
    });
});
