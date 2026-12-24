/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type OpenCodeUsageState } from "./types";

export const createOpenCodeUsageState = (): OpenCodeUsageState => ({
    usage: {
        inputTokens: 0,
        outputTokens: 0,
        reasoningTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costUsd: 0,
        contextMeasured: 0,
        contextLimit: 0,
        contextEstimated: false,
    },
    sessionTotalsSeen: false,
    lastContextRead: 0,
});
