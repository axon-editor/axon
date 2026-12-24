/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcMain } from "electron";
import type { SavePlanningDocumentInput } from "../../../shared/planning/planning";
import { PlanningDatabase } from "../store/planningDatabase";
import type { WorkspaceCapabilityRegistry } from "../../security/workspaceCapabilities";
import { isSavePlanningBoardItemInput } from "./validateBoardItem";

export function registerPlanningHandlers(
    workspaceCapabilities: WorkspaceCapabilityRegistry,
    deps: { onPlanningChanged?: (folderPath: string) => void } = {},
) {
    const database = new PlanningDatabase();
    const authorize = (rendererId: number, folderPath: unknown) => {
        if (typeof folderPath !== "string" || !folderPath.trim()) {
            throw new Error("A workspace is required for Planning.");
        }
        return workspaceCapabilities.assertRoot(rendererId, folderPath);
    };
    // Every mutation broadcasts after SQLite commits, not just agent writes:
    // the sidebar and editor tab each own a hook instance, so without this the
    // other surface only sees local edits after a manual reload.
    const notify = (folderPath: string) => deps.onPlanningChanged?.(folderPath);

    ipcMain.handle("planning:list", (event, folderPath: unknown) =>
        database.list(authorize(event.sender.id, folderPath)),
    );
    ipcMain.handle(
        "planning:save",
        (event, folderPath: unknown, input: unknown) => {
            if (!isSavePlanningDocumentInput(input)) {
                throw new Error("Invalid planning document.");
            }
            const folder = authorize(event.sender.id, folderPath);
            const saved = database.save(folder, input);
            notify(folder);
            return saved;
        },
    );
    ipcMain.handle(
        "planning:delete",
        (event, folderPath: unknown, id: unknown) => {
            if (typeof id !== "string")
                throw new Error("Invalid planning document id.");
            const folder = authorize(event.sender.id, folderPath);
            const deleted = database.delete(folder, id);
            if (deleted) notify(folder);
            return deleted;
        },
    );
    ipcMain.handle(
        "planning:move",
        (event, folderPath: unknown, id: unknown, x: unknown, y: unknown) => {
            if (typeof id !== "string")
                throw new Error("Invalid planning document id.");
            if (
                typeof x !== "number" ||
                typeof y !== "number" ||
                !Number.isFinite(x) ||
                !Number.isFinite(y)
            ) {
                throw new Error("Invalid board position.");
            }
            const folder = authorize(event.sender.id, folderPath);
            const moved = database.moveCard(folder, id, x, y);
            if (moved) notify(folder);
            return moved;
        },
    );
    // Board items are listed separately from documents so opening the board
    // fetches only rows the canvas draws, never card text bodies.
    ipcMain.handle("planning:listItems", (event, folderPath: unknown) =>
        database.listItems(authorize(event.sender.id, folderPath)),
    );
    ipcMain.handle(
        "planning:saveItem",
        (event, folderPath: unknown, input: unknown) => {
            // Untrusted renderer payloads are validated before SQLite sees them;
            // shapes, images, and strokes each have their own bounds in the guard.
            if (!isSavePlanningBoardItemInput(input)) {
                throw new Error("Invalid board item.");
            }
            // authorize runs last so a forged folder path cannot bypass workspace
            // capability checks even when the payload itself was valid.
            const folder = authorize(event.sender.id, folderPath);
            const saved = database.saveItem(folder, input);
            notify(folder);
            return saved;
        },
    );
    ipcMain.handle(
        "planning:deleteItem",
        (event, folderPath: unknown, id: unknown) => {
            // Only non-empty string ids can match a row; rejecting other types here
            // keeps SQLite binding errors from leaking through IPC.
            if (typeof id !== "string" || !id.trim()) {
                throw new Error("Invalid board item id.");
            }
            const folder = authorize(event.sender.id, folderPath);
            const deleted = database.deleteItem(folder, id);
            if (deleted) notify(folder);
            return deleted;
        },
    );
}

function isSavePlanningDocumentInput(
    value: unknown,
): value is SavePlanningDocumentInput {
    if (!value || typeof value !== "object") return false;
    const input = value as Partial<SavePlanningDocumentInput>;
    // Optional fields are checked with undefined guards so callers can omit
    // pinned and id on inserts while updates still validate their types.
    return (
        typeof input.kind === "string" &&
        typeof input.title === "string" &&
        typeof input.content === "string" &&
        (input.id === undefined || typeof input.id === "string") &&
        (input.pinned === undefined || typeof input.pinned === "boolean")
    );
}
