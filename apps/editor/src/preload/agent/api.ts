/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { AGENT_API_IPC_CHANNELS } from "@axon/ipc";
import type {
    AgentApiEventMessage,
    AgentApiHostRequest,
    AgentApiHostResponse,
    AgentApiHostResult,
} from "../../shared/agent/agentApi";

export const agentApiBridge = {
    onAgentApiRequest: (callback: (request: AgentApiHostRequest) => void) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: AgentApiHostRequest,
        ) => {
            // Main waits for the renderer's result on this request id before the
            // extension promise resolves, so the full envelope must reach the host.
            callback(request);
        };
        ipcRenderer.on(AGENT_API_IPC_CHANNELS.request, listener);
        return () =>
            ipcRenderer.removeListener(
                AGENT_API_IPC_CHANNELS.request,
                listener,
            );
    },
    reportAgentApiResult: (
        requestId: string,
        result: AgentApiHostResult,
    ): void => {
        // Results cover open, send, cancel, and conversation queries. Pairing the
        // request id keeps overlapping operations from resolving each other.
        const response: AgentApiHostResponse = { requestId, result };
        ipcRenderer.send(AGENT_API_IPC_CHANNELS.result, response);
    },
    reportAgentApiEvent: (message: AgentApiEventMessage): void => {
        // Only runs started through the Agent API emit events. Main still checks
        // run ownership before notifying extension listeners.
        ipcRenderer.send(AGENT_API_IPC_CHANNELS.event, message);
    },
};
