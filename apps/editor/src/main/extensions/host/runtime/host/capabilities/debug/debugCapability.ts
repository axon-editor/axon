/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { DebugRegistry } from "@axon/debug-api";
import { getDebugHost } from "../../../../../../debugger/api/host/debugHost";

interface CapabilityDisposable {
    dispose(): void;
}

export const createDebugCapability = (
    extensionId: string,
    currentRendererId: () => number | null,
    createDisposable: (onDispose: () => void) => CapabilityDisposable,
): DebugRegistry => ({
    async listAdapters() {
        const debugHost = getDebugHost();
        if (!debugHost) return [];
        return debugHost.listAdapters(currentRendererId());
    },
    async start(request) {
        const debugHost = getDebugHost();
        if (!debugHost) {
            return {
                ok: false,
                message: "The debug host is not configured.",
                snapshot: null,
            };
        }
        return debugHost.start(currentRendererId(), request);
    },
    async request(request) {
        const debugHost = getDebugHost();
        if (!debugHost) {
            return {
                ok: false,
                message: "The debug host is not configured.",
            };
        }
        return debugHost.request(currentRendererId(), request);
    },
    async stop(request) {
        const debugHost = getDebugHost();
        if (!debugHost) {
            return {
                ok: false,
                message: "The debug host is not configured.",
            };
        }
        return debugHost.stop(currentRendererId(), request);
    },
    onEvent(listener) {
        const debugHost = getDebugHost();
        if (!debugHost) {
            throw new Error("The debug host is not configured.");
        }
        const subscription = debugHost.onEvent(
            extensionId,
            currentRendererId(),
            listener,
        );
        return createDisposable(() => subscription.dispose());
    },
    async openDebugger() {
        const debugHost = getDebugHost();
        if (!debugHost) {
            return {
                ok: false,
                message: "The debug host is not configured.",
            };
        }
        return debugHost.openDebugger(currentRendererId());
    },
});
