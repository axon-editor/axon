/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Tabs API contract. Extensions describe tab operations with paths and
// serializable metadata; the host owns layout mutation, dirty-tab prompts, and
// the concrete pane and tab identity rules. This package is separate from the
// extension lifecycle contract so tab ownership stays with its own API.

export interface TabOpenFileRequest {
    path: string;
    line?: number;
    column?: number;
}

export interface TabCloseRequest {
    path: string;
}

export interface TabInfo {
    path: string;
    filePath: string | null;
    title: string;
    tooltip: string;
    active: boolean;
    virtual: boolean;
    fileBacked: boolean;
    pinned: boolean;
}

export interface TabOpenResult {
    ok: boolean;
    message: string;
    tab?: TabInfo;
}

export interface TabsRegistry {
    // Every operation resolves in the renderer that owns the editor layout. The
    // main process only validates and routes, so callers never receive a layout
    // object or direct access to React pane state.
    openFile(request: TabOpenFileRequest): Promise<TabOpenResult>;
    close(request: TabCloseRequest): Promise<TabOpenResult>;
    reveal(path: string): Promise<TabOpenResult>;
    list(): Promise<TabInfo[]>;
    getActive(): Promise<TabInfo | null>;
}
