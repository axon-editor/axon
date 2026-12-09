/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type AiToolDefinition } from "./ai";

export const PLANNING_TOOL_NAMES = [
  "planning_list",
  "planning_read",
  "planning_search",
  "planning_create",
  "planning_update",
  "planning_delete",
] as const;

export type PlanningToolName = (typeof PLANNING_TOOL_NAMES)[number];

export const PLANNING_WRITE_TOOL_NAMES = new Set<PlanningToolName>([
  "planning_create",
  "planning_update",
  "planning_delete",
]);

const PLANNING_TOOL_SPECS: Record<PlanningToolName, {
  title: string;
  description: string;
  properties: Record<string, { type: "string"; description: string }>;
  required: string[];
}> = {
  planning_list: {
    title: "List planning documents",
    description: "List the private planning documents for the current workspace.",
    properties: {},
    required: [],
  },
  planning_read: {
    title: "Read planning document",
    description: "Read one private planning document by its id.",
    properties: { id: { type: "string", description: "Planning document id." } },
    required: ["id"],
  },
  planning_search: {
    title: "Search planning documents",
    description: "Search private planning titles and content for the current workspace.",
    properties: { query: { type: "string", description: "Text to search for." } },
    required: ["query"],
  },
  planning_create: {
    title: "Create planning document",
    description: "Create a private planning document outside the repository.",
    properties: {
      kind: { type: "string", description: "architecture, decision, task, or note." },
      title: { type: "string", description: "Document title." },
      content: { type: "string", description: "Document content." },
    },
    required: ["kind", "title", "content"],
  },
  planning_update: {
    title: "Update planning document",
    description: "Update an existing private planning document.",
    properties: {
      id: { type: "string", description: "Planning document id." },
      kind: { type: "string", description: "architecture, decision, task, or note." },
      title: { type: "string", description: "Document title." },
      content: { type: "string", description: "Document content." },
    },
    required: ["id", "kind", "title", "content"],
  },
  planning_delete: {
    title: "Delete planning document",
    description: "Delete a private planning document by its id.",
    properties: { id: { type: "string", description: "Planning document id." } },
    required: ["id"],
  },
};

export function isPlanningToolName(name: string): name is PlanningToolName {
  return PLANNING_TOOL_NAMES.includes(name as PlanningToolName);
}

export function planningToolSpec(name: string) {
  return isPlanningToolName(name) ? PLANNING_TOOL_SPECS[name] : undefined;
}

export function planningToolDefinitions(): AiToolDefinition[] {
  return PLANNING_TOOL_NAMES.map((name) => {
    const spec = PLANNING_TOOL_SPECS[name];
    return {
      type: "function",
      function: {
        name,
        description: spec.description,
        parameters: {
          type: "object",
          properties: spec.properties,
          required: spec.required,
        },
      },
    };
  });
}
