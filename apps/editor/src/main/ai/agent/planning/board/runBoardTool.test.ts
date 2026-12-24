/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type {
    PlanningBoardItem,
    SavePlanningBoardItemInput,
} from "../../../../../shared/planning/planning";
import type { AgentPlanningAccess } from "../../planningAccess";
import { runBoardTool } from "./runBoardTool";

const TIMESTAMP = "2026-12-09T00:00:00.000Z";

function createPlanning(initial: PlanningBoardItem[] = []) {
    let items = initial.slice();
    let nextId = 1;
    const planning: AgentPlanningAccess = {
        list: () => [],
        save: vi.fn(),
        delete: vi.fn(),
        listBoardItems: () => items,
        saveBoardItem: vi.fn((input: SavePlanningBoardItemInput) => {
            const existing = input.id
                ? items.find((item) => item.id === input.id)
                : undefined;
            const saved = {
                id: input.id ?? `item-${nextId++}`,
                kind: input.kind,
                payload: input.payload,
                createdAt: existing?.createdAt ?? TIMESTAMP,
                updatedAt: TIMESTAMP,
            } as PlanningBoardItem;
            items = input.id
                ? items.map((item) => (item.id === input.id ? saved : item))
                : [...items, saved];
            return saved;
        }),
        deleteBoardItem: vi.fn((id: string) => {
            const before = items.length;
            items = items.filter((item) => item.id !== id);
            return items.length < before;
        }),
        confirmWrites: true,
    };
    return { planning, getItems: () => items };
}

function parseResult(result: { result?: string }) {
    return JSON.parse(result.result ?? "null") as Record<string, unknown>;
}

describe("runBoardTool", () => {
    it("creates a sticky note with canvas defaults", () => {
        const { planning } = createPlanning();
        const outcome = runBoardTool({
            name: "planning_board_create",
            args: { kind: "sticky", x: 40, y: 60, text: "Ship the board" },
            callId: "call-1",
            planning,
        });

        expect(outcome.ok).toBe(true);
        const saved = parseResult(outcome);
        expect(saved).toMatchObject({
            id: "item-1",
            kind: "sticky",
            x: 40,
            y: 60,
            width: 190,
            height: 160,
            text: "Ship the board",
            color: "#fde68a",
        });
        expect(planning.saveBoardItem).toHaveBeenCalledOnce();
    });

    it("patches only supplied fields and applies dx/dy translation", () => {
        const { planning } = createPlanning([
            {
                id: "sticky-1",
                kind: "sticky",
                payload: {
                    x: 10,
                    y: 20,
                    width: 190,
                    height: 160,
                    text: "Old",
                    color: "#fde68a",
                },
                createdAt: TIMESTAMP,
                updatedAt: TIMESTAMP,
            },
        ]);

        const outcome = runBoardTool({
            name: "planning_board_update",
            args: { id: "sticky-1", text: "New", dx: 5, dy: -10 },
            callId: "call-2",
            planning,
        });

        expect(outcome.ok).toBe(true);
        expect(parseResult(outcome)).toMatchObject({
            x: 15,
            y: 10,
            width: 190,
            height: 160,
            text: "New",
            color: "#fde68a",
        });
    });

    it("reads image metadata without returning the inline data URL", () => {
        const src = "data:image/png;base64,AAAA";
        const { planning } = createPlanning([
            {
                id: "image-1",
                kind: "image",
                payload: {
                    x: 0,
                    y: 0,
                    width: 240,
                    height: 160,
                    src,
                    alt: "Mockup",
                },
                createdAt: TIMESTAMP,
                updatedAt: TIMESTAMP,
            },
        ]);

        const outcome = runBoardTool({
            name: "planning_board_read",
            args: { id: "image-1" },
            callId: "call-3",
            planning,
        });

        expect(outcome.ok).toBe(true);
        const read = parseResult(outcome);
        expect(read).toMatchObject({
            id: "image-1",
            kind: "image",
            alt: "Mockup",
            mimeType: "image/png",
            dataUrlLength: src.length,
        });
        expect(read.src).toBeUndefined();
    });

    it("moves a stroke by its bounding box and deletes it", () => {
        const { planning } = createPlanning();
        const created = runBoardTool({
            name: "planning_board_create",
            args: {
                kind: "stroke",
                points: [10, 20, 30, 40],
            },
            callId: "call-4",
            planning,
        });
        expect(created.ok).toBe(true);

        const moved = runBoardTool({
            name: "planning_board_update",
            args: { id: "item-1", x: 100, y: 200 },
            callId: "call-5",
            planning,
        });
        expect(parseResult(moved)).toMatchObject({
            x: 100,
            y: 200,
            points: [100, 200, 120, 220],
        });

        const deleted = runBoardTool({
            name: "planning_board_delete",
            args: { id: "item-1" },
            callId: "call-6",
            planning,
        });
        expect(deleted.ok).toBe(true);
        expect(
            runBoardTool({
                name: "planning_board_delete",
                args: { id: "item-1" },
                callId: "call-7",
                planning,
            }),
        ).toMatchObject({ ok: false, message: "Board item not found." });
    });

    it("rejects invalid patches before touching the database", () => {
        const { planning } = createPlanning([
            {
                id: "sticky-1",
                kind: "sticky",
                payload: {
                    x: 0,
                    y: 0,
                    width: 190,
                    height: 160,
                    text: "Keep me",
                    color: "#fde68a",
                },
                createdAt: TIMESTAMP,
                updatedAt: TIMESTAMP,
            },
        ]);

        const outcome = runBoardTool({
            name: "planning_board_update",
            args: { id: "sticky-1", text: "   " },
            callId: "call-8",
            planning,
        });

        expect(outcome.ok).toBe(false);
        expect(outcome.message).toContain("Text cannot be empty");
        expect(planning.saveBoardItem).not.toHaveBeenCalled();
    });
});
