/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import net from "net";
import type { DapTransport } from "./transport";

export function connectTcpTransport(port: number): Promise<DapTransport> {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection({ host: "127.0.0.1", port });
        socket.once("connect", () =>
            resolve({
                write: (packet) => socket.write(packet),
                close: () => socket.destroy(),
                onData: (listener) => socket.on("data", listener),
                onError: (listener) => socket.once("error", listener),
                onClose: (listener) => socket.once("close", listener),
            }),
        );
        socket.once("error", reject);
    });
}
