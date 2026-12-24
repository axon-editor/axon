/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { EventEmitter } from "events";
import { describe, expect, it, vi } from "vitest";
import { connectTcpTransport } from "../tcpTransport";

const socketFactory = vi.hoisted(() => ({ createConnection: vi.fn() }));
vi.mock("net", () => ({ default: socketFactory }));

describe("connectTcpTransport", () => {
    it("connects the DAP transport to a loopback adapter socket", async () => {
        const socket = new EventEmitter() as EventEmitter & {
            write: ReturnType<typeof vi.fn>;
            destroy: ReturnType<typeof vi.fn>;
        };
        socket.write = vi.fn();
        socket.destroy = vi.fn();
        socketFactory.createConnection.mockReturnValue(socket);
        const transportPromise = connectTcpTransport(42);
        socket.emit("connect");
        const transport = await transportPromise;
        const received = vi.fn();
        transport.onData(received);
        transport.write(Buffer.from("dap-packet"));
        socket.emit("data", Buffer.from("dap-response"));
        expect(socket.write).toHaveBeenCalledWith(Buffer.from("dap-packet"));
        expect(received).toHaveBeenCalledWith(Buffer.from("dap-response"));
        transport.close();
        expect(socket.destroy).toHaveBeenCalledOnce();
    });
});
