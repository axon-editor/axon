/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { TasksRegistry } from "@axon/tasks-api";
import { getTasksHost } from "../../../../../tasks/api/host/tasksHost";

interface CapabilityDisposable {
    dispose(): void;
}

export const createTasksCapability = (
    extensionId: string,
    currentRendererId: () => number | null,
    createDisposable: (onDispose: () => void) => CapabilityDisposable,
): TasksRegistry => ({
    async list(request) {
        const tasksHost = getTasksHost();
        if (!tasksHost) return [];
        return tasksHost.list(currentRendererId(), request);
    },
    async run(request) {
        const tasksHost = getTasksHost();
        if (!tasksHost) {
            return {
                ok: false,
                message: "The tasks host is not configured.",
            };
        }
        return tasksHost.run(currentRendererId(), request);
    },
    async stop(request) {
        const tasksHost = getTasksHost();
        if (!tasksHost) {
            return {
                ok: false,
                message: "The tasks host is not configured.",
            };
        }
        return tasksHost.stop(currentRendererId(), request);
    },
    onOutput(listener) {
        const tasksHost = getTasksHost();
        if (!tasksHost) {
            throw new Error("The tasks host is not configured.");
        }
        const subscription = tasksHost.onOutput(
            extensionId,
            currentRendererId(),
            listener,
        );
        return createDisposable(() => subscription.dispose());
    },
    onFinished(listener) {
        const tasksHost = getTasksHost();
        if (!tasksHost) {
            throw new Error("The tasks host is not configured.");
        }
        const subscription = tasksHost.onFinished(
            extensionId,
            currentRendererId(),
            listener,
        );
        return createDisposable(() => subscription.dispose());
    },
    async openTaskRunner() {
        const tasksHost = getTasksHost();
        if (!tasksHost) {
            return {
                ok: false,
                message: "The tasks host is not configured.",
            };
        }
        return tasksHost.openTaskRunner(currentRendererId());
    },
});
