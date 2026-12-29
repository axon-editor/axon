/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { OutputRegistry } from "@axon/output-api";
import { getOutputHost } from "../../../../../api/output/host/outputHost";

export const createOutputCapability = (
    extensionId: string,
    currentRendererId: () => number | null,
): OutputRegistry => ({
    async append(request) {
        const outputHost = getOutputHost();
        if (!outputHost) {
            return {
                ok: false,
                message: "The output host is not configured.",
            };
        }
        return outputHost.append(currentRendererId(), extensionId, request);
    },
    async get(request) {
        const outputHost = getOutputHost();
        if (!outputHost) {
            return {
                ok: false,
                message: "The output host is not configured.",
                entries: [],
            };
        }
        return outputHost.get(currentRendererId(), request);
    },
    async open() {
        const outputHost = getOutputHost();
        if (!outputHost) {
            return {
                ok: false,
                message: "The output host is not configured.",
            };
        }
        return outputHost.open(currentRendererId());
    },
});
