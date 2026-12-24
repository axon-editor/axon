/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export interface DapTransport {
    write(packet: Buffer): void;
    close(): void;
    onData(listener: (chunk: Buffer) => void): void;
    onError(listener: (error: Error) => void): void;
    onClose(listener: () => void): void;
}
