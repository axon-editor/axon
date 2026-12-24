/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Renderer-facing planning API. Extracted from the preload root because that
// file sits at the line limit; index.ts spreads this object into the exposed
// "axon" bridge, so the renderer-facing contract stays identical.
import { ipcRenderer } from "electron";
import type {
    PlanningBoardItem,
    PlanningChangedEvent,
    PlanningDocument,
    SavePlanningBoardItemInput,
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
    deletePlanningDocument: (
        folderPath: string,
        id: string,
    ): Promise<boolean> =>
        ipcRenderer.invoke("planning:delete", folderPath, id),
    movePlanningCard: (folderPath: string, id: string, x: number, y: number) =>
        ipcRenderer.invoke("planning:move", folderPath, id, x, y),
    listBoardItems: (folderPath: string): Promise<PlanningBoardItem[]> =>
        ipcRenderer.invoke("planning:listItems", folderPath),
    saveBoardItem: (
        folderPath: string,
        input: SavePlanningBoardItemInput,
    ): Promise<PlanningBoardItem> =>
        ipcRenderer.invoke("planning:saveItem", folderPath, input),
    deleteBoardItem: (folderPath: string, id: string): Promise<boolean> =>
        ipcRenderer.invoke("planning:deleteItem", folderPath, id),
    // Main pushes this after agent writes so open boards and drawers refresh
    // while the user watches. The returned cleanup keeps React effect teardown
    // from stacking duplicate listeners across folder switches.
    onPlanningChanged: (callback: (event: PlanningChangedEvent) => void) => {
        const listener = (_event: unknown, event: PlanningChangedEvent) =>
            callback(event);
        ipcRenderer.on("planning:changed", listener);
        return () => ipcRenderer.removeListener("planning:changed", listener);
    },
};
