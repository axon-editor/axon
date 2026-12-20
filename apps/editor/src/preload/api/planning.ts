/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Renderer-facing planning API. Extracted from the preload root because that
// file sits at the line limit; index.ts spreads this object into the exposed
// "axon" bridge, so the renderer-facing contract stays identical.
import { ipcRenderer } from "electron";
import type {
  PlanningDocument,
  SavePlanningDocumentInput,
} from "../../shared/planning/planning";

export const planningApi = {
  listPlanningDocuments: (folderPath: string): Promise<PlanningDocument[]> =>
    ipcRenderer.invoke("planning:list", folderPath),
  savePlanningDocument: (
    folderPath: string,
    input: SavePlanningDocumentInput,
  ): Promise<PlanningDocument> =>
    ipcRenderer.invoke("planning:save", folderPath, input),
  deletePlanningDocument: (folderPath: string, id: string): Promise<boolean> =>
    ipcRenderer.invoke("planning:delete", folderPath, id),
  movePlanningCard: (folderPath: string, id: string, x: number, y: number) =>
    ipcRenderer.invoke("planning:move", folderPath, id, x, y),
};
