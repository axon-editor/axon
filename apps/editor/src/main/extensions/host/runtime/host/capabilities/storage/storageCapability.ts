/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { StorageRegistry } from "@axon/storage-api";
import { getStorageHost } from "../../../../../api/storage/host/storageHost";

export const createStorageCapability = (
    extensionId: string,
    currentFolderPath: () => string | null,
): StorageRegistry => ({
    async get(request) {
        const storageHost = getStorageHost();
        if (!storageHost) {
            return {
                ok: false,
                message: "The storage host is not configured.",
                found: false,
            };
        }
        return storageHost.get(extensionId, currentFolderPath(), request);
    },
    async set(request) {
        const storageHost = getStorageHost();
        if (!storageHost) {
            return {
                ok: false,
                message: "The storage host is not configured.",
            };
        }
        return storageHost.set(extensionId, currentFolderPath(), request);
    },
    async delete(request) {
        const storageHost = getStorageHost();
        if (!storageHost) {
            return {
                ok: false,
                message: "The storage host is not configured.",
            };
        }
        return storageHost.delete(extensionId, currentFolderPath(), request);
    },
    async keys(request) {
        const storageHost = getStorageHost();
        if (!storageHost) {
            return {
                ok: false,
                message: "The storage host is not configured.",
                keys: [],
            };
        }
        return storageHost.keys(extensionId, currentFolderPath(), request);
    },
    async clear(request) {
        const storageHost = getStorageHost();
        if (!storageHost) {
            return {
                ok: false,
                message: "The storage host is not configured.",
            };
        }
        return storageHost.clear(extensionId, currentFolderPath(), request);
    },
});
