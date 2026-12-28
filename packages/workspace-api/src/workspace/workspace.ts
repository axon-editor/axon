/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Workspace API contract. Extensions describe file, search, root, index, and
// watcher operations with serializable values; Axon owns workspace trust,
// approval boundaries, file watching, indexing, and renderer routing. This
// package is separate from the extension lifecycle contract so workspace
// ownership stays with its own API.

export interface WorkspaceDisposable {
    dispose(): void;
}

export interface WorkspaceRootInfo {
    id: string;
    name: string;
    path: string;
    trusted: boolean | null;
    active: boolean;
}

export interface WorkspaceReadDirectoryRequest {
    path?: string;
}

export interface WorkspaceEntry {
    name: string;
    path: string;
    relativePath: string;
    kind: "file" | "directory";
}

export interface WorkspaceDirectoryResult {
    ok: boolean;
    message: string;
    path?: string;
    entries?: WorkspaceEntry[];
}

export interface WorkspaceReadFileRequest {
    path: string;
}

export interface WorkspaceFileContent {
    path: string;
    relativePath: string;
    content: string;
    readOnly: boolean;
    external: boolean;
}

export interface WorkspaceReadFileResult {
    ok: boolean;
    message: string;
    file?: WorkspaceFileContent;
}

export interface WorkspaceWriteFileRequest {
    path: string;
    content: string;
}

export interface WorkspaceActionResult {
    ok: boolean;
    message: string;
    path?: string;
}

export interface WorkspaceSearchRequest {
    query: string;
    rootPath?: string;
}

export interface WorkspaceSearchMatch {
    path: string;
    relativePath: string;
    line: number;
    column: number;
    preview: string;
}

export interface WorkspaceSearchResult {
    ok: boolean;
    message: string;
    matches: WorkspaceSearchMatch[];
}

export interface WorkspaceIndexRequest {
    rootPath?: string;
}

export interface WorkspaceIndexedFile {
    name: string;
    path: string;
    relativePath: string;
    extension: string;
    languageId: string | null;
    sizeBytes: number;
    modifiedAt: string;
}

export interface WorkspaceIndexSummary {
    workspacePath: string;
    generatedAt: string;
    indexedFileCount: number;
    folderCount: number;
    truncated: boolean;
    languageCounts: Record<string, number>;
    files: WorkspaceIndexedFile[];
}

export interface WorkspaceIndexResult {
    ok: boolean;
    message: string;
    index?: WorkspaceIndexSummary;
}

export type WorkspaceFileChangeKind = "create" | "change" | "delete" | "unknown";

export interface WorkspaceFileChange {
    path: string;
    relativePath: string;
    kind: WorkspaceFileChangeKind;
}

export interface WorkspaceFilesChangedEvent {
    rootPath: string;
    changes: WorkspaceFileChange[];
}

export interface WorkspaceIndexProviderRequest {
    workspacePath: string;
    signal?: AbortSignal;
}

export interface WorkspaceIndexProvider {
    indexWorkspace(
        request: WorkspaceIndexProviderRequest,
    ): Promise<void> | void;
}

export interface WorkspaceRegistry {
    // Queries and file operations are scoped to the renderer window that
    // invoked the extension. Main validates payloads and routes work back there
    // so extensions never receive local layout, trust, or filesystem handles.
    getRoots(): Promise<WorkspaceRootInfo[]>;
    getActiveRoot(): Promise<WorkspaceRootInfo | null>;
    readDirectory(
        request?: WorkspaceReadDirectoryRequest,
    ): Promise<WorkspaceDirectoryResult>;
    readFile(request: WorkspaceReadFileRequest): Promise<WorkspaceReadFileResult>;
    writeFile(request: WorkspaceWriteFileRequest): Promise<WorkspaceActionResult>;
    search(request: WorkspaceSearchRequest): Promise<WorkspaceSearchResult>;
    getIndex(request?: WorkspaceIndexRequest): Promise<WorkspaceIndexResult>;
    onDidChangeFiles(
        listener: (event: WorkspaceFilesChangedEvent) => void,
    ): WorkspaceDisposable;
    registerWorkspaceIndexProvider(
        providerId: string,
        provider: WorkspaceIndexProvider,
    ): WorkspaceDisposable;
}
