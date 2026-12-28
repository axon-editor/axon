/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { SettingsRegistry } from "@axon/settings-api";
import { getSettingsHost } from "../../../../../settings/api/host/settingsHost";

interface CapabilityDisposable {
    dispose(): void;
}

export const createSettingsCapability = (
    extensionId: string,
    currentRendererId: () => number | null,
    createDisposable: (onDispose: () => void) => CapabilityDisposable,
): SettingsRegistry => ({
    async get(request) {
        const settingsHost = getSettingsHost();
        if (!settingsHost) {
            return {
                ok: false,
                message: "The settings host is not configured.",
            };
        }
        return settingsHost.get(currentRendererId(), request);
    },
    async getDefaults(request) {
        const settingsHost = getSettingsHost();
        if (!settingsHost) {
            return {
                ok: false,
                message: "The settings host is not configured.",
            };
        }
        return settingsHost.getDefaults(currentRendererId(), request);
    },
    async set(request) {
        const settingsHost = getSettingsHost();
        if (!settingsHost) {
            return {
                ok: false,
                message: "The settings host is not configured.",
            };
        }
        return settingsHost.set(currentRendererId(), request);
    },
    async update(request) {
        const settingsHost = getSettingsHost();
        if (!settingsHost) {
            return {
                ok: false,
                message: "The settings host is not configured.",
            };
        }
        return settingsHost.update(currentRendererId(), request);
    },
    async reset(request) {
        const settingsHost = getSettingsHost();
        if (!settingsHost) {
            return {
                ok: false,
                message: "The settings host is not configured.",
            };
        }
        return settingsHost.reset(currentRendererId(), request);
    },
    async preview(request) {
        const settingsHost = getSettingsHost();
        if (!settingsHost) {
            return {
                ok: false,
                message: "The settings host is not configured.",
            };
        }
        return settingsHost.preview(currentRendererId(), request);
    },
    async clearPreview() {
        const settingsHost = getSettingsHost();
        if (!settingsHost) {
            return {
                ok: false,
                message: "The settings host is not configured.",
            };
        }
        return settingsHost.clearPreview(currentRendererId());
    },
    onDidChange(listener) {
        const settingsHost = getSettingsHost();
        if (!settingsHost) {
            throw new Error("The settings host is not configured.");
        }
        const subscription = settingsHost.onDidChange(
            extensionId,
            currentRendererId(),
            listener,
        );
        return createDisposable(() => subscription.dispose());
    },
    async open() {
        const settingsHost = getSettingsHost();
        if (!settingsHost) {
            return {
                ok: false,
                message: "The settings host is not configured.",
            };
        }
        return settingsHost.open(currentRendererId());
    },
});
