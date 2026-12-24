/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import {
    inspectNativeToolchain,
    resolveNativeDebugger,
} from "./nativeDebugger";

const resolveRuntimeCommand = vi.hoisted(() => vi.fn());

vi.mock("../../../languageTools/install/ecosystemInstaller", () => ({
    resolveRuntimeCommand,
}));

describe("native debugger discovery", () => {
    it("prefers a system DAP adapter while still reporting the underlying engines", async () => {
        resolveRuntimeCommand.mockImplementation(
            async ([command]: string[]) => ({
                command:
                    command === "gdb" ||
                    command === "lldb" ||
                    command === "lldb-dap"
                        ? `/usr/bin/${command}`
                        : undefined,
                env: {},
            }),
        );

        await expect(resolveNativeDebugger()).resolves.toEqual({
            command: "/usr/bin/lldb-dap",
            transport: "stdio",
            source: "system",
        });
        await expect(inspectNativeToolchain()).resolves.toMatchObject({
            gdb: "/usr/bin/gdb",
            lldb: "/usr/bin/lldb",
            lldbDap: "/usr/bin/lldb-dap",
        });
    });

    it("does not mistake a debugger engine for a DAP adapter", async () => {
        resolveRuntimeCommand.mockImplementation(async ([command]: string[]) =>
            command === "gdb" || command === "lldb"
                ? { command: `/usr/bin/${command}`, env: {} }
                : null,
        );

        await expect(resolveNativeDebugger()).resolves.toBeNull();
        await expect(inspectNativeToolchain()).resolves.toMatchObject({
            gdb: "/usr/bin/gdb",
            lldb: "/usr/bin/lldb",
            lldbDap: null,
            gdbDap: null,
        });
    });
});
