/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ChildProcessWithoutNullStreams } from "child_process";
import type { DapTransport } from "./transport";

export function createStdioTransport(
    process: ChildProcessWithoutNullStreams,
): DapTransport {
    return {
        write: (packet) => process.stdin.write(packet),
        close: () => process.kill(),
        onData: (listener) => process.stdout.on("data", listener),
        onError: (listener) => process.once("error", listener),
        onClose: (listener) => process.once("exit", listener),
    };
}
