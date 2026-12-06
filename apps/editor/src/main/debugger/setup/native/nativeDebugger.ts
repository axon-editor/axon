/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { resolveRuntimeCommand } from "../../../languageTools/install/ecosystemInstaller";

const NATIVE_DEBUGGER_COMMANDS = ["lldb-dap", "lldb-vscode", "gdb-dap"];

export async function resolveNativeDebugger() {
  // These adapters are already protocol-compatible and cost nothing to use
  // when a developer has installed the native toolchain on the host machine.
  return resolveRuntimeCommand(NATIVE_DEBUGGER_COMMANDS);
}
