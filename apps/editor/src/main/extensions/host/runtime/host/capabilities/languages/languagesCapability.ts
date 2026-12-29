/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { LanguagesRegistry } from "@axon/languages-api";
import { getLanguagesHost } from "../../../../../../lsp/api/host/languagesHost";

interface CapabilityDisposable {
    dispose(): void;
}

export const createLanguagesCapability = (
    extensionId: string,
    currentRendererId: () => number | null,
    createDisposable: (onDispose: () => void) => CapabilityDisposable,
): LanguagesRegistry => ({
    async getServers(request) {
        const languagesHost = getLanguagesHost();
        if (!languagesHost) return [];
        return languagesHost.getServers(currentRendererId(), request);
    },
    async start(request) {
        const languagesHost = getLanguagesHost();
        if (!languagesHost) {
            return {
                ok: false,
                message: "The languages host is not configured.",
                servers: [],
            };
        }
        return languagesHost.start(currentRendererId(), request);
    },
    async stop(request) {
        const languagesHost = getLanguagesHost();
        if (!languagesHost) {
            return {
                ok: false,
                message: "The languages host is not configured.",
                servers: [],
            };
        }
        return languagesHost.stop(currentRendererId(), request);
    },
    async refreshDiagnostics(request) {
        const languagesHost = getLanguagesHost();
        if (!languagesHost) {
            return {
                ok: false,
                message: "The languages host is not configured.",
                serverIds: [],
            };
        }
        return languagesHost.refreshDiagnostics(currentRendererId(), request);
    },
    async listTools() {
        const languagesHost = getLanguagesHost();
        if (!languagesHost) return [];
        return languagesHost.listTools(currentRendererId());
    },
    onDiagnostics(listener) {
        const languagesHost = getLanguagesHost();
        if (!languagesHost) {
            throw new Error("The languages host is not configured.");
        }
        const subscription = languagesHost.onDiagnostics(
            extensionId,
            currentRendererId(),
            listener,
        );
        return createDisposable(() => subscription.dispose());
    },
    onLog(listener) {
        const languagesHost = getLanguagesHost();
        if (!languagesHost) {
            throw new Error("The languages host is not configured.");
        }
        const subscription = languagesHost.onLog(
            extensionId,
            currentRendererId(),
            listener,
        );
        return createDisposable(() => subscription.dispose());
    },
    async openLanguageTools() {
        const languagesHost = getLanguagesHost();
        if (!languagesHost) {
            return {
                ok: false,
                message: "The languages host is not configured.",
            };
        }
        return languagesHost.openLanguageTools(currentRendererId());
    },
});
