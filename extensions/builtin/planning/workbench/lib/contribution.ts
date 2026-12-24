/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    BUILTIN_WORKBENCH_CONTRIBUTIONS,
    resolveRequiredWorkbenchContribution,
} from "@axon-editor/workbench/contrib/extensions/lib/builtinWorkbenchContributions";
import type { ExtensionState } from "@axon-editor/shared/extensions/extensions";

export const AXON_PLANNING_EXTENSION_ID = "axon.planning";
export const AXON_PLANNING_VIEW_ID = "axon.planning";

export interface PlanningWorkbenchContribution {
    extensionId: string;
    viewId: string;
    viewTitle: string;
}

export function resolvePlanningWorkbenchContribution(
    extensionState: ExtensionState | null | undefined,
): PlanningWorkbenchContribution | null {
    const resolved = resolveRequiredWorkbenchContribution(
        extensionState,
        BUILTIN_WORKBENCH_CONTRIBUTIONS.planning,
    );
    if (!resolved) return null;

    return {
        extensionId: AXON_PLANNING_EXTENSION_ID,
        viewId: AXON_PLANNING_VIEW_ID,
        viewTitle: resolved.views[AXON_PLANNING_VIEW_ID]?.title ?? "Plan",
    };
}
