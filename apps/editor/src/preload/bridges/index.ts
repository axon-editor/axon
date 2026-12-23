/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { extensionPreviewBridge } from "../extensions/preview";
import { tabsBridge } from "../api/tabs";
import { terminalApiBridge } from "../api/terminalApi";
import { agentApiBridge } from "../agent/api";

// The editor preload exposes every capability bridge through one spread so the
// main preload file stays below the repository line-count ceiling as APIs grow.
export const capabilityBridges = {
  ...extensionPreviewBridge,
  ...tabsBridge,
  ...terminalApiBridge,
  ...agentApiBridge,
};
