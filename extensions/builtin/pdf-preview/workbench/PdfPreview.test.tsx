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
import PdfPreview from "./PdfPreview";

const pdfjs = vi.hoisted(() => ({
    getDocument: vi.fn(),
    GlobalWorkerOptions: { workerSrc: "" },
    PasswordResponses: { NEED_PASSWORD: 1, INCORRECT_PASSWORD: 2 },
}));

vi.mock("pdfjs-dist", () => pdfjs);
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
    default: "pdf.worker.mjs",
}));
vi.mock("@axon-editor/renderer/shared/hooks/useLocalAssetUrl", () => ({
    useLocalAssetUrl: () => "axon://local/token",
}));
vi.mock("./viewer/PdfPageCanvas", () => ({
    default: (props: {
        pageNumber: number;
        fitWidth: boolean;
        zoom: number;
        rotation: number;
        active: boolean;
        searchQuery: string;
        activeMatchIndex: number;
    }) => (
        <div
            data-testid="pdf-page"
            data-page={props.pageNumber}
            data-active={String(props.active)}
            data-fit-width={String(props.fitWidth)}
            data-zoom={props.zoom}
            data-rotation={props.rotation}
            data-search-query={props.searchQuery}
            data-active-match={props.activeMatchIndex}
        />
    ),
}));

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

interface FakeDocument {
    numPages: number;
    getPage: ReturnType<typeof vi.fn>;
}

interface FakeLoadingTask {
    promise: Promise<FakeDocument>;
    onPassword:
        | ((updatePassword: (password: string) => void, reason: number) => void)
        | null;
    destroy: ReturnType<typeof vi.fn>;
}

const createDocument = (numPages = 3, textItems = ["hello world hello"]) => ({
    numPages,
    getPage: vi.fn(() =>
        Promise.resolve({
            getViewport: () => ({ width: 612, height: 792 }),
            getTextContent: () =>
                Promise.resolve({ items: textItems.map((str) => ({ str })) }),
        }),
    ),
});

const createLoadingTask = (
    documentPromise: Promise<FakeDocument>,
): FakeLoadingTask => ({
    promise: documentPromise,
    onPassword: null,
    destroy: vi.fn(() => Promise.resolve()),
});

const flush = async () => {
    await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
    });
};

describe("PdfPreview", () => {
    let container: HTMLDivElement;
    let root: Root;
    let openLocalAsset: ReturnType<typeof vi.fn>;

    beforeAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    });

    afterAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    });

    beforeEach(() => {
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
        pdfjs.getDocument.mockReset();
        openLocalAsset = vi.fn(() => Promise.resolve());
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: { openLocalAsset },
        });
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
    });

    it("renders a continuous page stack and drives page, zoom, rotation, and fit controls", async () => {
        pdfjs.getDocument.mockReturnValue(
            createLoadingTask(Promise.resolve(createDocument())),
        );

        act(() => root.render(<PdfPreview filePath="/repo/docs/spec.pdf" />));
        expect(container.textContent).toContain("Loading PDF...");

        await flush();
        expect(container.textContent).toContain("spec.pdf");
        expect(container.textContent).toContain("/ 3");

        const page = () => container.querySelector('[data-testid="pdf-page"]');
        const activePage = () =>
            container.querySelector('[data-active="true"]');
        expect(
            container.querySelectorAll('[data-testid="pdf-page"]'),
        ).toHaveLength(3);
        expect(activePage()?.getAttribute("data-page")).toBe("1");

        const clickButton = (label: string) => {
            const button = container.querySelector(
                `button[aria-label="${label}"]`,
            );
            expect(button).not.toBeNull();
            act(() => {
                button!.dispatchEvent(
                    new MouseEvent("click", { bubbles: true }),
                );
            });
        };

        clickButton("Next page");
        expect(activePage()?.getAttribute("data-page")).toBe("2");

        clickButton("Zoom in");
        expect(page()?.getAttribute("data-zoom")).toBe("1.25");
        expect(page()?.getAttribute("data-fit-width")).toBe("false");

        clickButton("Rotate clockwise");
        expect(page()?.getAttribute("data-rotation")).toBe("90");

        clickButton("Fit width");
        expect(page()?.getAttribute("data-fit-width")).toBe("true");

        clickButton("Open in system viewer");
        expect(openLocalAsset).toHaveBeenCalledExactlyOnceWith(
            "/repo/docs/spec.pdf",
        );
    });

    it("searches extracted page text and steps through matches", async () => {
        pdfjs.getDocument.mockReturnValue(
            createLoadingTask(
                Promise.resolve(
                    createDocument(2, ["first hello", "hello again hello"]),
                ),
            ),
        );

        act(() => root.render(<PdfPreview filePath="/repo/docs/spec.pdf" />));
        await flush();

        const searchButton = container.querySelector(
            'button[aria-label="Search PDF"]',
        );
        act(() => {
            searchButton!.dispatchEvent(
                new MouseEvent("click", { bubbles: true }),
            );
        });

        const input = container.querySelector<HTMLInputElement>(
            'input[aria-label="Search in PDF"]',
        );
        expect(input).not.toBeNull();
        act(() => {
            const valueSetter = Object.getOwnPropertyDescriptor(
                HTMLInputElement.prototype,
                "value",
            )?.set;
            valueSetter?.call(input, "hello");
            input!.dispatchEvent(new Event("input", { bubbles: true }));
        });
        await flush();
        await flush();
        await flush();

        expect(container.textContent).toContain("1/6");
        expect(
            container
                .querySelector('[data-testid="pdf-page"]')
                ?.getAttribute("data-search-query"),
        ).toBe("hello");

        const nextMatch = container.querySelector(
            'button[aria-label="Next match"]',
        );
        act(() => {
            nextMatch!.dispatchEvent(
                new MouseEvent("click", { bubbles: true }),
            );
        });
        expect(container.textContent).toContain("2/6");
    });

    it("prompts for a password through PDF.js and forwards the entry", async () => {
        const loadingTask = createLoadingTask(new Promise(() => {}));
        const updatePassword = vi.fn();
        pdfjs.getDocument.mockReturnValue(loadingTask);

        act(() => root.render(<PdfPreview filePath="/repo/locked.pdf" />));

        act(() => {
            loadingTask.onPassword?.(
                updatePassword,
                pdfjs.PasswordResponses.NEED_PASSWORD,
            );
        });
        expect(container.textContent).toContain("Password required");

        const input = container.querySelector<HTMLInputElement>(
            'input[aria-label="PDF password"]',
        );
        expect(input).not.toBeNull();
        act(() => {
            const valueSetter = Object.getOwnPropertyDescriptor(
                HTMLInputElement.prototype,
                "value",
            )?.set;
            valueSetter?.call(input, "secret");
            input!.dispatchEvent(new Event("input", { bubbles: true }));
        });

        const form = container.querySelector("form");
        expect(form).not.toBeNull();
        act(() => {
            form!.dispatchEvent(
                new Event("submit", { bubbles: true, cancelable: true }),
            );
        });
        expect(updatePassword).toHaveBeenCalledExactlyOnceWith("secret");
    });
});
