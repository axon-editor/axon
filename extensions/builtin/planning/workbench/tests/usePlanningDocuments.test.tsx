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
    PlanningChangedEvent,
    PlanningDocument,
} from "@axon-editor/shared/planning/planning";
import { usePlanningDocuments } from "../state/usePlanningDocuments";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};
const TIMESTAMP = "2026-12-21T00:00:00.000Z";

describe("usePlanningDocuments", () => {
    let container: HTMLDivElement;
    let root: Root;
    let documents: PlanningDocument[];
    let listener: ((event: PlanningChangedEvent) => void) | null;
    let latest: ReturnType<typeof usePlanningDocuments>;

    function Harness() {
        latest = usePlanningDocuments("/workspace");
        return null;
    }

    function flush() {
        return act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    }

    beforeEach(() => {
        documents = [
            {
                id: "doc-1",
                kind: "note",
                title: "Old title",
                content: "Old body",
                pinned: false,
                boardX: null,
                boardY: null,
                createdAt: TIMESTAMP,
                updatedAt: TIMESTAMP,
            },
        ];
        listener = null;
        const axon = {
            listPlanningDocuments: vi.fn(async () => documents),
            savePlanningDocument: vi.fn(
                async (_folder: string, input: unknown) => {
                    const saved = {
                        id: "doc-1",
                        kind: "note",
                        title: "Saved",
                        content: "Saved body",
                        pinned: false,
                        boardX: null,
                        boardY: null,
                        createdAt: TIMESTAMP,
                        updatedAt: TIMESTAMP,
                        ...(input as Record<string, unknown>),
                    } as PlanningDocument;
                    return saved;
                },
            ),
            deletePlanningDocument: vi.fn(async () => true),
            movePlanningCard: vi.fn(async () => true),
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

    it("syncs an open drawer when another surface updates the card", async () => {
        act(() => root.render(<Harness />));
        await flush();
        expect(latest.documents).toHaveLength(1);

        act(() => latest.openDocument(documents[0]));
        expect(latest.title).toBe("Old title");
        expect(latest.content).toBe("Old body");

        documents = [
            {
                ...documents[0],
                title: "Updated by agent",
                content: "Fresh body",
                updatedAt: "2026-12-21T00:01:00.000Z",
            },
        ];
        act(() => listener?.({ folderPath: "/workspace" }));
        await flush();

        expect(latest.documents[0].title).toBe("Updated by agent");
        expect(latest.title).toBe("Updated by agent");
        expect(latest.content).toBe("Fresh body");
    });
});
