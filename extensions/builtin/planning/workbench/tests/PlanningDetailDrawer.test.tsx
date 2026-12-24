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
import PlanningDetailDrawer from "../sidebar/root/board/PlanningDetailDrawer";

vi.mock("@axon-builtin-markdown/MarkdownPreview", () => ({
    default: ({ content }: { content: string }) => (
        <div data-testid="markdown-preview">{content}</div>
    ),
}));

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

describe("PlanningDetailDrawer", () => {
    let container: HTMLDivElement;
    let root: Root;

    const props = {
        folderPath: "/workspace",
        detailId: "doc-1",
        documentTitle: "Plan",
        content: "# Hello",
        kind: "note" as const,
        saving: false,
        saveError: null,
        hasDocument: true,
        onTitleChange: vi.fn(),
        onContentChange: vi.fn(),
        onKindChange: vi.fn(),
        onRequestDelete: vi.fn(),
        onClose: vi.fn(),
    };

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
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
    });

    it("opens existing cards in full-height preview and switches to write", () => {
        act(() => root.render(<PlanningDetailDrawer {...props} />));

        expect(
            container.querySelector('[data-testid="markdown-preview"]')
                ?.textContent,
        ).toBe("# Hello");
        expect(container.querySelector("textarea")).toBeNull();
        const labels = [...container.querySelectorAll("button")].map(
            (button) => button.textContent,
        );
        expect(labels).toContain("Write");
        expect(labels).toContain("Preview");
        expect(labels).not.toContain("Save");
        expect(labels).not.toContain("Edit");

        act(() => {
            const write = [...container.querySelectorAll("button")].find(
                (button) => button.textContent === "Write",
            );
            write?.click();
        });

        const textarea = container.querySelector(
            "textarea",
        ) as HTMLTextAreaElement | null;
        expect(textarea?.value).toBe("# Hello");
        expect(
            container.querySelector('[data-testid="markdown-preview"]'),
        ).toBeNull();
    });

    it("starts new drafts in write mode", () => {
        act(() =>
            root.render(
                <PlanningDetailDrawer
                    {...props}
                    detailId="draft"
                    hasDocument={false}
                />,
            ),
        );

        expect(
            (container.querySelector("textarea") as HTMLTextAreaElement | null)
                ?.value,
        ).toBe("# Hello");
        expect(
            container.querySelector('[data-testid="markdown-preview"]'),
        ).toBeNull();
    });
});
