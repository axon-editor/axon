/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type PlanningBoardItem,
    type PlanningDocument,
    type SavePlanningBoardItemInput,
    type SavePlanningDocumentInput,
} from "../../../shared/planning/planning";

export interface AgentPlanningAccess {
    list: () => PlanningDocument[];
    save: (input: SavePlanningDocumentInput) => PlanningDocument;
    delete: (id: string) => boolean;
    // Board access mirrors the renderer's IPC surface so agent writes and
    // human edits pass through the same SQLite rows and validation rules.
    listBoardItems: () => PlanningBoardItem[];
    saveBoardItem: (input: SavePlanningBoardItemInput) => PlanningBoardItem;
    deleteBoardItem: (id: string) => boolean;
    confirmWrites: boolean;
}
