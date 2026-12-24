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
    PlanningBoardItem,
    PlanningChangedEvent,
    PlanningDocument,
    SavePlanningBoardItemInput,
} from "@axon-editor/shared/planning/planning";
import PlanningBoardTab from "../../boardTab/components/PlanningBoardTab";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};
const TIMESTAMP = "2026-12-21T00:00:00.000Z";
const FOLDER_PATH = "/workspace";

describe("PlanningBoard context menu", () => {
    let container: HTMLDivElement;
    let root: Root;
    let documents: PlanningDocument[];
    let items: PlanningBoardItem[];
    let axon: {
        listPlanningDocuments: ReturnType<typeof vi.fn>;
        savePlanningDocument: ReturnType<typeof vi.fn>;
        deletePlanningDocument: ReturnType<typeof vi.fn>;
        movePlanningCard: ReturnType<typeof vi.fn>;
        listBoardItems: ReturnType<typeof vi.fn>;
        saveBoardItem: ReturnType<typeof vi.fn>;
        deleteBoardItem: ReturnType<typeof vi.fn>;
        onPlanningChanged: ReturnType<typeof vi.fn>;
    };

    const flush = () =>
        act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

    const rightClick = (target: Element) => {
        act(() => {
            target.dispatchEvent(
                new MouseEvent("contextmenu", {
                    bubbles: true,
                    cancelable: true,
                    clientX: 120,
                    clientY: 80,
                }),
            );
        });
    };

    const press = (element: Element) => {
        act(() => {
            element.dispatchEvent(
                new MouseEvent("pointerdown", {
                    bubbles: true,
                    cancelable: true,
                    button: 0,
                }),
            );
            element.dispatchEvent(
                new MouseEvent("mousedown", {
                    bubbles: true,
                    cancelable: true,
                    button: 0,
                }),
            );
            (element as HTMLElement).click();
        });
    };

    const menuItem = (label: string) => {
        const item = [
            ...document.body.querySelectorAll('[role="menuitem"]'),
        ].find((element) => element.textContent?.trim() === label);
        if (!item) throw new Error(`Missing menu item: ${label}`);
        return item as HTMLButtonElement;
    };

    const buttonWithText = (label: string) => {
        const button = [...document.body.querySelectorAll("button")].find(
            (element) => element.textContent?.trim() === label,
        );
        if (!button) throw new Error(`Missing button: ${label}`);
        return button as HTMLButtonElement;
    };

    beforeEach(() => {
        documents = [
            {
                id: "doc-1",
                kind: "note",
                title: "Plan",
                content: "Board body",
                pinned: false,
                boardX: 24,
                boardY: 24,
                createdAt: TIMESTAMP,
                updatedAt: TIMESTAMP,
            },
        ];
        items = [
            {
                id: "item-1",
                kind: "sticky",
                payload: {
                    x: 300,
                    y: 40,
                    width: 190,
                    height: 160,
                    text: "Note",
                    color: "#fde68a",
                },
                createdAt: TIMESTAMP,
                updatedAt: TIMESTAMP,
            },
        ];
        axon = {
            listPlanningDocuments: vi.fn(async () => documents),
            savePlanningDocument: vi.fn(async () => documents[0]),
            deletePlanningDocument: vi.fn(
                async (_folder: string, id: string) => {
                    documents = documents.filter(
                        (document) => document.id !== id,
                    );
                    return true;
                },
            ),
            movePlanningCard: vi.fn(async () => true),
            listBoardItems: vi.fn(async () => items),
            saveBoardItem: vi.fn(
                async (_folder: string, input: SavePlanningBoardItemInput) => {
                    const saved = {
                        id: input.id ?? "item-saved",
                        kind: input.kind,
                        payload: input.payload,
                        createdAt: TIMESTAMP,
                        updatedAt: TIMESTAMP,
                    } as PlanningBoardItem;
                    return saved;
                },
            ),
            deleteBoardItem: vi.fn(async (_folder: string, id: string) => {
                items = items.filter((item) => item.id !== id);
                return true;
            }),
            onPlanningChanged: vi.fn(
                (_callback: (event: PlanningChangedEvent) => void) => () =>
                    undefined,
            ),
        };
        (window as unknown as { axon: typeof axon }).axon = axon;
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    beforeAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    });

    afterAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
    });

    it("opens details from a right-clicked planning card", async () => {
        act(() => root.render(<PlanningBoardTab folderPath={FOLDER_PATH} />));
        await flush();

        const card = [...container.querySelectorAll("button")].find((button) =>
            button.textContent?.includes("Plan"),
        );
        if (!card) throw new Error("Planning card not rendered");
        rightClick(card);

        press(menuItem("Open"));
        await flush();

        expect(container.textContent).toContain("Details");
    });

    it("confirms before deleting a right-clicked planning card", async () => {
        act(() => root.render(<PlanningBoardTab folderPath={FOLDER_PATH} />));
        await flush();

        const card = [...container.querySelectorAll("button")].find((button) =>
            button.textContent?.includes("Plan"),
        );
        if (!card) throw new Error("Planning card not rendered");
        rightClick(card);

        expect(menuItem("Open").textContent).toContain("Open");
        press(menuItem("Delete"));

        expect(document.body.textContent).toContain("Delete planning card?");
        expect(axon.deletePlanningDocument).not.toHaveBeenCalled();

        press(buttonWithText("Delete card"));
        await flush();

        expect(axon.deletePlanningDocument).toHaveBeenCalledWith(
            FOLDER_PATH,
            "doc-1",
        );
    });

    it("confirms before deleting a right-clicked canvas item", async () => {
        act(() => root.render(<PlanningBoardTab folderPath={FOLDER_PATH} />));
        await flush();

        const item = container.querySelector('[data-board-item-id="item-1"]');
        if (!item) throw new Error("Board item not rendered");
        rightClick(item);

        press(menuItem("Delete"));

        expect(document.body.textContent).toContain("Delete board item?");
        expect(document.body.textContent).toContain("This sticky note");
        expect(axon.deleteBoardItem).not.toHaveBeenCalled();

        press(buttonWithText("Delete item"));
        await flush();

        expect(axon.deleteBoardItem).toHaveBeenCalledWith(
            FOLDER_PATH,
            "item-1",
        );
    });
});
