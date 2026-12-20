/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export type PlanningDocumentKind =
  | "architecture"
  | "decision"
  | "task"
  | "note";

export interface PlanningDocument {
  id: string;
  kind: PlanningDocumentKind;
  title: string;
  content: string;
  pinned: boolean;
  // Board coordinates in canvas space; null until the card is placed or
  // dragged, which surfaces render as a deterministic default slot.
  boardX: number | null;
  boardY: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavePlanningDocumentInput {
  id?: string;
  kind: PlanningDocumentKind;
  title: string;
  content: string;
  pinned?: boolean;
}

export interface PlanningWorkspaceSnapshot {
  root: string;
  documents: PlanningDocument[];
}
