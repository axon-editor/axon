/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcMain } from "electron";
import type {
  SavePlanningDocumentInput,
} from "../../../shared/planning/planning";
import { PlanningDatabase } from "../store/planningDatabase";
import type { WorkspaceCapabilityRegistry } from "../../security/workspaceCapabilities";

export function registerPlanningHandlers(
  workspaceCapabilities: WorkspaceCapabilityRegistry,
) {
  const database = new PlanningDatabase();
  const authorize = (rendererId: number, folderPath: unknown) => {
    if (typeof folderPath !== "string" || !folderPath.trim()) {
      throw new Error("A workspace is required for Planning.");
    }
    return workspaceCapabilities.assertRoot(rendererId, folderPath);
  };

  ipcMain.handle("planning:list", (event, folderPath: unknown) =>
    database.list(authorize(event.sender.id, folderPath)),
  );
  ipcMain.handle(
    "planning:save",
    (event, folderPath: unknown, input: unknown) => {
      if (!isSavePlanningDocumentInput(input)) {
        throw new Error("Invalid planning document.");
      }
      return database.save(authorize(event.sender.id, folderPath), input);
    },
  );
  ipcMain.handle(
    "planning:delete",
    (event, folderPath: unknown, id: unknown) => {
      if (typeof id !== "string") throw new Error("Invalid planning document id.");
      return database.delete(authorize(event.sender.id, folderPath), id);
    },
  );
  ipcMain.handle(
    "planning:move",
    (event, folderPath: unknown, id: unknown, x: unknown, y: unknown) => {
      if (typeof id !== "string") throw new Error("Invalid planning document id.");
      if (
        typeof x !== "number" ||
        typeof y !== "number" ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      ) {
        throw new Error("Invalid board position.");
      }
      return database.moveCard(authorize(event.sender.id, folderPath), id, x, y);
    },
  );
}

function isSavePlanningDocumentInput(value: unknown): value is SavePlanningDocumentInput {
  if (!value || typeof value !== "object") return false;
  const input = value as Partial<SavePlanningDocumentInput>;
  return (
    typeof input.kind === "string" &&
    typeof input.title === "string" &&
    typeof input.content === "string" &&
    (input.id === undefined || typeof input.id === "string") &&
    (input.pinned === undefined || typeof input.pinned === "boolean")
  );
}
