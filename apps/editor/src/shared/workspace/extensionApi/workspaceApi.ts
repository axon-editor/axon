/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    WorkspaceEntry,
    WorkspaceFileChange,
    WorkspaceFileContent,
    WorkspaceFilesChangedEvent,
    WorkspaceIndexSummary,
    WorkspaceReadDirectoryRequest,
    WorkspaceReadFileRequest,
    WorkspaceRootInfo,
    WorkspaceSearchMatch,
    WorkspaceSearchRequest,
    WorkspaceWriteFileRequest,
} from "@axon/workspace-api";

export type {
    WorkspaceEntry,
    WorkspaceFileChange,
    WorkspaceFileContent,
    WorkspaceFilesChangedEvent,
    WorkspaceIndexSummary,
    WorkspaceReadDirectoryRequest,
    WorkspaceReadFileRequest,
    WorkspaceRootInfo,
    WorkspaceSearchMatch,
    WorkspaceSearchRequest,
    WorkspaceWriteFileRequest,
};

export type WorkspaceApiHostPayload =
    | { operation: "getRoots" }
    | { operation: "getActiveRoot" }
    | { operation: "readDirectory"; request: WorkspaceReadDirectoryRequest }
    | { operation: "readFile"; request: WorkspaceReadFileRequest }
    | { operation: "writeFile"; request: WorkspaceWriteFileRequest }
    | { operation: "search"; request: WorkspaceSearchRequest }
    | { operation: "getIndex"; request: { rootPath?: string } };

export type WorkspaceApiHostRequest = WorkspaceApiHostPayload & {
    requestId: string;
};

export interface WorkspaceApiHostResult {
    ok: boolean;
    message: string;
    roots?: WorkspaceRootInfo[];
    root?: WorkspaceRootInfo | null;
    path?: string;
    entries?: WorkspaceEntry[];
    file?: WorkspaceFileContent;
    matches?: WorkspaceSearchMatch[];
    index?: WorkspaceIndexSummary;
}

export interface WorkspaceApiHostResponse {
    requestId: string;
    result: WorkspaceApiHostResult;
}

export interface WorkspaceApiFileChangeMessage {
    event: "files-changed";
    payload: WorkspaceFilesChangedEvent;
}
