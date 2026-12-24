/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { resolveRuntimeCommand } from "../../../languageTools/install/ecosystemInstaller";

export interface NativeToolchain {
    gdb: string | null;
    lldb: string | null;
    lldbDap: string | null;
    lldbVscode: string | null;
    gdbDap: string | null;
}

export interface NativeDapRuntime {
    command: string;
    transport: "stdio";
    source: "system";
}

export async function inspectNativeToolchain(): Promise<NativeToolchain> {
    const [gdb, lldb, lldbDap, lldbVscode, gdbDap] = await Promise.all([
        resolveRuntimeCommand(["gdb"]),
        resolveRuntimeCommand(["lldb"]),
        resolveRuntimeCommand(["lldb-dap"]),
        resolveRuntimeCommand(["lldb-vscode"]),
        resolveRuntimeCommand(["gdb-dap"]),
    ]);
    return {
        gdb: gdb?.command ?? null,
        lldb: lldb?.command ?? null,
        lldbDap: lldbDap?.command ?? null,
        lldbVscode: lldbVscode?.command ?? null,
        gdbDap: gdbDap?.command ?? null,
    };
}

export async function resolveNativeDebugger() {
    const toolchain = await inspectNativeToolchain();
    // gdb and lldb are engines, not DAP servers. They still matter for setup
    // diagnostics, but only the protocol-facing companions can be spawned here.
    const command =
        toolchain.lldbDap ?? toolchain.lldbVscode ?? toolchain.gdbDap;
    return command
        ? { command, transport: "stdio" as const, source: "system" as const }
        : null;
}
