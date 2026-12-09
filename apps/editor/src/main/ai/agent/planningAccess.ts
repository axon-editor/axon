/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
  type PlanningDocument,
  type SavePlanningDocumentInput,
} from "../../../shared/planning/planning";

export interface AgentPlanningAccess {
  list: () => PlanningDocument[];
  save: (input: SavePlanningDocumentInput) => PlanningDocument;
  delete: (id: string) => boolean;
  confirmWrites: boolean;
}
