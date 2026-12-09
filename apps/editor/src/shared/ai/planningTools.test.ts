/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
  planningToolDefinitions,
  planningToolSpec,
  PLANNING_WRITE_TOOL_NAMES,
} from "./planningTools";

describe("planning tools", () => {
  it("exposes read and write tools to the agent", () => {
    const definitions = planningToolDefinitions();
    expect(definitions.map((definition) => definition.function.name)).toEqual([
      "planning_list",
      "planning_read",
      "planning_search",
      "planning_create",
      "planning_update",
      "planning_delete",
    ]);
    expect(PLANNING_WRITE_TOOL_NAMES.has("planning_create")).toBe(true);
    expect(PLANNING_WRITE_TOOL_NAMES.has("planning_search")).toBe(false);
  });

  it("describes required arguments for document updates", () => {
    expect(planningToolSpec("planning_update")?.required).toEqual([
      "id",
      "kind",
      "title",
      "content",
    ]);
    expect(planningToolSpec("not_a_planning_tool")).toBeUndefined();
  });
});
