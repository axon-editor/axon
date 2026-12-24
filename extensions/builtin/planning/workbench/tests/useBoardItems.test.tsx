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
    SavePlanningBoardItemInput,
} from "@axon-editor/shared/planning/planning";
import { useBoardItems } from "../state/useBoardItems";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};
const TIMESTAMP = "2026-12-21T00:00:00.000Z";

describe("useBoardItems", () => {
    let container: HTMLDivElement;
    let root: Root;
    let stored: Map<string, PlanningBoardItem>;
    let listener: ((event: PlanningChangedEvent) => void) | null;
    let latest: ReturnType<typeof useBoardItems>;

    function Harness() {
        latest = useBoardItems("/workspace");
        return null;
    }

    function flush() {
        return act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    }

    beforeEach(() => {
        stored = new Map();
        listener = null;
        const axon = {
            listBoardItems: vi.fn(async () => Array.from(stored.values())),
            saveBoardItem: vi.fn(
                async (_folder: string, input: SavePlanningBoardItemInput) => {
                    const existing = input.id
                        ? stored.get(input.id)
                        : undefined;
                    const saved = {
                        id: input.id ?? `server-${stored.size + 1}`,
                        kind: input.kind,
                        payload: input.payload,
                        createdAt: existing?.createdAt ?? TIMESTAMP,
                        updatedAt: TIMESTAMP,
                    } as PlanningBoardItem;
                    stored.set(saved.id, saved);
                    return saved;
                },
            ),
            deleteBoardItem: vi.fn(async (_folder: string, id: string) =>
                stored.delete(id),
            ),
            onPlanningChanged: vi.fn(
                (callback: (event: PlanningChangedEvent) => void) => {
                    listener = callback;
                    return () => {
                        if (listener === callback) listener = null;
                    };
                },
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

    it("undoes and redoes item creation through SQLite", async () => {
        act(() => root.render(<Harness />));
        await flush();
        expect(latest.items).toEqual([]);

        await act(async () => {
            await latest.saveItem({
                kind: "sticky",
                payload: {
                    x: 10,
                    y: 20,
                    width: 190,
                    height: 160,
                    text: "Note",
                    color: "#fde68a",
                },
            });
        });
        await flush();
        expect(latest.items).toHaveLength(1);
        expect(latest.canUndo).toBe(true);
        expect(latest.canRedo).toBe(false);

        act(() => latest.undo());
        await flush();
        expect(latest.items).toEqual([]);
        expect(latest.canRedo).toBe(true);
        expect(stored.size).toBe(0);

        act(() => latest.redo());
        await flush();
        expect(latest.items).toHaveLength(1);
        expect(stored.size).toBe(1);
        expect(latest.canUndo).toBe(true);
    });

    it("refreshes items when another surface announces a change", async () => {
        act(() => root.render(<Harness />));
        await flush();

        stored.set("external-1", {
            id: "external-1",
            kind: "sticky",
            payload: {
                x: 0,
                y: 0,
                width: 190,
                height: 160,
                text: "From agent",
                color: "#fde68a",
            },
            createdAt: TIMESTAMP,
            updatedAt: TIMESTAMP,
        });
        act(() => listener?.({ folderPath: "/workspace" }));
        await flush();

        expect(latest.items.map((item) => item.id)).toEqual(["external-1"]);
    });
});
