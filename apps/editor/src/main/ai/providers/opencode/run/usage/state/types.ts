/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type AiUsageInfo } from "../../../../../../../shared/ai/ai";

export interface OpenCodeUsageState {
    usage: AiUsageInfo;
    // Marks that the provider sent session totals. Until it does, per-step
    // events are summed because older servers only emit step.ended.
    sessionTotalsSeen: boolean;
    lastContextRead: number;
}
