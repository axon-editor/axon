/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { TestingRegistry } from "@axon/testing-api";
import { getTestingHost } from "../../../../../../tests/api/host/testingHost";

interface CapabilityDisposable {
    dispose(): void;
}

export const createTestingCapability = (
    extensionId: string,
    currentRendererId: () => number | null,
    createDisposable: (onDispose: () => void) => CapabilityDisposable,
): TestingRegistry => ({
    async discover(request) {
        const testingHost = getTestingHost();
        if (!testingHost) {
            return {
                ok: false,
                message: "The testing host is not configured.",
                providers: [],
                items: [],
            };
        }
        return testingHost.discover(currentRendererId(), request);
    },
    async run(request) {
        const testingHost = getTestingHost();
        if (!testingHost) {
            return {
                ok: false,
                message: "The testing host is not configured.",
                runId: null,
                provider: null,
            };
        }
        return testingHost.run(currentRendererId(), request);
    },
    async stop(request) {
        const testingHost = getTestingHost();
        if (!testingHost) {
            return {
                ok: false,
                message: "The testing host is not configured.",
                stopped: 0,
            };
        }
        return testingHost.stop(currentRendererId(), request);
    },
    onOutput(listener) {
        const testingHost = getTestingHost();
        if (!testingHost) {
            throw new Error("The testing host is not configured.");
        }
        const subscription = testingHost.onOutput(
            extensionId,
            currentRendererId(),
            listener,
        );
        return createDisposable(() => subscription.dispose());
    },
    onFinished(listener) {
        const testingHost = getTestingHost();
        if (!testingHost) {
            throw new Error("The testing host is not configured.");
        }
        const subscription = testingHost.onFinished(
            extensionId,
            currentRendererId(),
            listener,
        );
        return createDisposable(() => subscription.dispose());
    },
    async openTestExplorer() {
        const testingHost = getTestingHost();
        if (!testingHost) {
            return {
                ok: false,
                message: "The testing host is not configured.",
            };
        }
        return testingHost.openTestExplorer(currentRendererId());
    },
});
