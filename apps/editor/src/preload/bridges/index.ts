/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { extensionPreviewBridge } from "../extensions/preview";
import { tabsBridge } from "../api/tabs";
import { terminalApiBridge } from "../api/terminalApi";
import { agentApiBridge } from "../agent/api";
import { workspaceApiBridge } from "../workspace/api";
import { gitApiBridge } from "../git/api";
import { settingsApiBridge } from "../settingsApi/api";
import { tasksApiBridge } from "../tasksApi/api";
import { testingApiBridge } from "../testingApi/api";
import { debugApiBridge } from "../debugApi/api";
import { languagesApiBridge } from "../languagesApi/api";
import { webviewApiBridge } from "../webviewApi/api";
import { outputApiBridge } from "../outputApi/api";
import { toastApiBridge } from "../toastApi/api";
import { lspApiBridge } from "../lsp/api";

// The editor preload exposes every capability bridge through one spread so the
// preload entry stays a composition boundary and each feature owns the channel
// names and argument shapes it exposes to the renderer.
export const capabilityBridges = {
    ...extensionPreviewBridge,
    ...tabsBridge,
    ...terminalApiBridge,
    ...agentApiBridge,
    ...workspaceApiBridge,
    ...gitApiBridge,
    ...settingsApiBridge,
    ...tasksApiBridge,
    ...testingApiBridge,
    ...debugApiBridge,
    ...languagesApiBridge,
    ...webviewApiBridge,
    ...outputApiBridge,
    ...toastApiBridge,
    ...lspApiBridge,
};
