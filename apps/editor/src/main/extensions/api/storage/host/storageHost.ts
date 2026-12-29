/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type {
    StorageActionResult,
    StorageGetResult,
    StorageKeysResult,
    StorageScope,
} from "@axon/storage-api";
import {
    getSafeExtensionStorageFolder,
    normalizeStorageDeleteRequest,
    normalizeStorageGetRequest,
    normalizeStorageScopeRequest,
    normalizeStorageSetRequest,
    parseStorageDocument,
    serializeStorageDocument,
} from "../model/storageApiModel";

const STORAGE_FILE_NAME = "storage.json";

export interface StorageHostDependencies {
    getUserDataPath: () => string;
}

export interface StorageHost {
    get(
        extensionId: string,
        folderPath: string | null,
        request: unknown,
    ): Promise<StorageGetResult>;
    set(
        extensionId: string,
        folderPath: string | null,
        request: unknown,
    ): Promise<StorageActionResult>;
    delete(
        extensionId: string,
        folderPath: string | null,
        request: unknown,
    ): Promise<StorageActionResult>;
    keys(
        extensionId: string,
        folderPath: string | null,
        request?: unknown,
    ): Promise<StorageKeysResult>;
    clear(
        extensionId: string,
        folderPath: string | null,
        request?: unknown,
    ): Promise<StorageActionResult>;
}

const getErrorCode = (error: unknown) => {
    if (typeof error !== "object" || error === null) return null;
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
};

const isPathInside = (rootPath: string, candidatePath: string) => {
    const relativePath = path.relative(rootPath, candidatePath);
    return (
        relativePath !== "" &&
        relativePath !== ".." &&
        !relativePath.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relativePath)
    );
};

export const createStorageHost = (
    deps: StorageHostDependencies,
): StorageHost => {
    const queues = new Map<string, Promise<void>>();

    const resolveStorageFilePath = (
        extensionId: unknown,
        scope: StorageScope,
        folderPath: string | null,
    ): { ok: true; filePath: string } | { ok: false; message: string } => {
        if (
            typeof extensionId !== "string" ||
            extensionId.trim().length === 0
        ) {
            return { ok: false, message: "Extension id is required." };
        }
        const safeExtensionId = getSafeExtensionStorageFolder(extensionId);
        if (scope === "workspace" && !folderPath) {
            return {
                ok: false,
                message: "Open a workspace before using workspace storage.",
            };
        }
        const baseRoot =
            scope === "global"
                ? path.resolve(deps.getUserDataPath(), "extension-storage")
                : path.resolve(folderPath!, ".axon", "extension-storage");
        const filePath = path.resolve(
            baseRoot,
            safeExtensionId,
            STORAGE_FILE_NAME,
        );
        if (!isPathInside(baseRoot, filePath)) {
            return { ok: false, message: "Invalid extension storage path." };
        }
        return { ok: true, filePath };
    };

    const runExclusive = <T>(
        filePath: string,
        operation: () => Promise<T>,
    ): Promise<T> => {
        const previous = queues.get(filePath) ?? Promise.resolve();
        const current = previous.catch(() => undefined).then(operation);
        const settled = current.then(
            () => undefined,
            () => undefined,
        );
        queues.set(filePath, settled);
        return current.finally(() => {
            if (queues.get(filePath) === settled) queues.delete(filePath);
        });
    };

    const readEntries = async (
        filePath: string,
    ): Promise<
        | { ok: true; entries: Map<string, unknown> }
        | { ok: false; message: string }
    > => {
        let raw: string;
        try {
            raw = await fs.readFile(filePath, "utf8");
        } catch (error) {
            if (getErrorCode(error) === "ENOENT") {
                return { ok: true, entries: new Map() };
            }
            return {
                ok: false,
                message: "Could not read extension storage.",
            };
        }
        const parsed = parseStorageDocument(raw);
        if (!parsed.ok) return parsed;
        return { ok: true, entries: parsed.document.entries };
    };

    const writeEntries = async (
        filePath: string,
        entries: Map<string, unknown>,
    ) => {
        const directoryPath = path.dirname(filePath);
        await fs.mkdir(directoryPath, { recursive: true });
        const temporaryPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
        try {
            // Write to a sibling temp file and rename so a crash or failed write
            // cannot leave a partially written storage document behind.
            await fs.writeFile(temporaryPath, serializeStorageDocument(entries), {
                encoding: "utf8",
                mode: 0o600,
            });
            await fs.rename(temporaryPath, filePath);
        } catch (error) {
            await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
            throw error;
        }
    };

    const failGet = (message: string): StorageGetResult => ({
        ok: false,
        message,
        found: false,
    });

    return {
        async get(extensionId, folderPath, rawRequest) {
            const normalized = normalizeStorageGetRequest(rawRequest);
            if (!normalized.ok) return failGet(normalized.message);
            const resolved = resolveStorageFilePath(
                extensionId,
                normalized.value.scope,
                folderPath,
            );
            if (!resolved.ok) return failGet(resolved.message);
            try {
                return await runExclusive(resolved.filePath, async () => {
                    const read = await readEntries(resolved.filePath);
                    if (!read.ok) return failGet(read.message);
                    const { key } = normalized.value;
                    if (!read.entries.has(key)) {
                        return {
                            ok: true,
                            message: `No stored value for ${key}.`,
                            found: false,
                        };
                    }
                    return {
                        ok: true,
                        message: `Read stored value for ${key}.`,
                        found: true,
                        value: read.entries.get(key),
                    };
                });
            } catch {
                return failGet("Could not read extension storage.");
            }
        },
        async set(extensionId, folderPath, rawRequest) {
            const normalized = normalizeStorageSetRequest(rawRequest);
            if (!normalized.ok) return normalized;
            const resolved = resolveStorageFilePath(
                extensionId,
                normalized.value.scope,
                folderPath,
            );
            if (!resolved.ok) return resolved;
            try {
                return await runExclusive(resolved.filePath, async () => {
                    const read = await readEntries(resolved.filePath);
                    if (!read.ok) return read;
                    read.entries.set(
                        normalized.value.key,
                        normalized.value.value,
                    );
                    await writeEntries(resolved.filePath, read.entries);
                    return {
                        ok: true,
                        message: `Stored value for ${normalized.value.key}.`,
                    };
                });
            } catch {
                return {
                    ok: false,
                    message: "Could not write extension storage.",
                };
            }
        },
        async delete(extensionId, folderPath, rawRequest) {
            const normalized = normalizeStorageDeleteRequest(rawRequest);
            if (!normalized.ok) return normalized;
            const resolved = resolveStorageFilePath(
                extensionId,
                normalized.value.scope,
                folderPath,
            );
            if (!resolved.ok) return resolved;
            try {
                return await runExclusive(resolved.filePath, async () => {
                    const read = await readEntries(resolved.filePath);
                    if (!read.ok) return read;
                    const existed = read.entries.delete(normalized.value.key);
                    if (!existed) {
                        return {
                            ok: true,
                            message: `No stored value for ${normalized.value.key}.`,
                        };
                    }
                    await writeEntries(resolved.filePath, read.entries);
                    return {
                        ok: true,
                        message: `Deleted stored value for ${normalized.value.key}.`,
                    };
                });
            } catch {
                return {
                    ok: false,
                    message: "Could not write extension storage.",
                };
            }
        },
        async keys(extensionId, folderPath, rawRequest) {
            const normalized = normalizeStorageScopeRequest(rawRequest);
            if (!normalized.ok) {
                return { ok: false, message: normalized.message, keys: [] };
            }
            const resolved = resolveStorageFilePath(
                extensionId,
                normalized.value.scope,
                folderPath,
            );
            if (!resolved.ok) {
                return { ok: false, message: resolved.message, keys: [] };
            }
            try {
                return await runExclusive(resolved.filePath, async () => {
                    const read = await readEntries(resolved.filePath);
                    if (!read.ok) {
                        return { ok: false, message: read.message, keys: [] };
                    }
                    const keys = [...read.entries.keys()].sort();
                    return {
                        ok: true,
                        message: `Listed ${keys.length} storage ${keys.length === 1 ? "key" : "keys"}.`,
                        keys,
                    };
                });
            } catch {
                return {
                    ok: false,
                    message: "Could not read extension storage.",
                    keys: [],
                };
            }
        },
        async clear(extensionId, folderPath, rawRequest) {
            const normalized = normalizeStorageScopeRequest(rawRequest);
            if (!normalized.ok) return normalized;
            const resolved = resolveStorageFilePath(
                extensionId,
                normalized.value.scope,
                folderPath,
            );
            if (!resolved.ok) return resolved;
            try {
                return await runExclusive(resolved.filePath, async () => {
                    await fs.rm(resolved.filePath, { force: true });
                    return {
                        ok: true,
                        message: "Cleared extension storage.",
                    };
                });
            } catch {
                return {
                    ok: false,
                    message: "Could not clear extension storage.",
                };
            }
        },
    };
};

let configuredStorageHost: StorageHost | null = null;

export const configureStorageHost = (host: StorageHost | null) => {
    configuredStorageHost = host;
};

export const getStorageHost = () => configuredStorageHost;
