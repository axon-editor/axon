/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// jsdom's Blob implementation does not expose the standard Blob.stream()
// method, but Shiki 4.6+ decompresses its inlined Oniguruma wasm through
// Blob.stream() and DecompressionStream. Chromium provides both at runtime, so
// this bridge is only needed to keep the jsdom test environment aligned.
if (
    typeof Blob !== "undefined" &&
    typeof Blob.prototype.stream !== "function"
) {
    Blob.prototype.stream = function stream() {
        const blob = this;
        return new ReadableStream<Uint8Array>({
            async start(controller) {
                const buffer = await blob.arrayBuffer();
                controller.enqueue(new Uint8Array(buffer));
                controller.close();
            },
        });
    };
}
