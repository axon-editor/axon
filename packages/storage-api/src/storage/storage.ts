/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Storage API contract. Extensions keep JSON-compatible values in global or
// workspace-scoped key-value storage. Axon owns storage file paths, JSON
// validation, atomic writes, workspace authorization, and extension isolation;
// extensions never choose filesystem paths. This package stays separate from the
// extension lifecycle contract so storage ownership lives with its own API.

export type StorageScope = "global" | "workspace";

export interface StorageGetRequest {
    key: string;
    scope?: StorageScope;
}

export interface StorageSetRequest {
    key: string;
    value: unknown;
    scope?: StorageScope;
}

export interface StorageDeleteRequest {
    key: string;
    scope?: StorageScope;
}

export interface StorageKeysRequest {
    scope?: StorageScope;
}

export interface StorageClearRequest {
    scope?: StorageScope;
}

export interface StorageGetResult {
    ok: boolean;
    message: string;
    found: boolean;
    value?: unknown;
}

export interface StorageActionResult {
    ok: boolean;
    message: string;
}

export interface StorageKeysResult {
    ok: boolean;
    message: string;
    keys: string[];
}

export interface StorageRegistry {
    // Keys are scoped to the calling extension and the chosen scope. Workspace
    // operations use the workspace authorized for the current invocation, so
    // extensions never supply filesystem paths.
    get(request: StorageGetRequest): Promise<StorageGetResult>;
    set(request: StorageSetRequest): Promise<StorageActionResult>;
    delete(request: StorageDeleteRequest): Promise<StorageActionResult>;
    keys(request?: StorageKeysRequest): Promise<StorageKeysResult>;
    clear(request?: StorageClearRequest): Promise<StorageActionResult>;
}
