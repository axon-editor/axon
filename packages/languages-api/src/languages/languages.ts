/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Languages API contract. Extensions inspect language server and managed tool
// status, start and stop workspace servers, refresh diagnostics, and subscribe
// to diagnostics and log events with serializable values. Axon owns server
// executables, process lifecycle, workspace containment, event routing, and the
// Language Tools modal. This package stays separate from the extension lifecycle
// contract so language ownership lives with its own API.

export interface LanguageServerStatus {
    id: string;
    label: string;
    languages: string[];
    status: "starting" | "running" | "available" | "missing" | "failed";
    available: boolean;
    relevant: boolean;
    running: boolean;
    startable: boolean;
    bundled: boolean;
    command: string;
    detail: string;
    installHint: string;
    runtimeHint?: string;
    runtimeRequirement?: string;
    lastError?: string;
}

export interface LanguageServerLifecycleResult {
    ok: boolean;
    message: string;
    servers: LanguageServerStatus[];
}

export interface LanguageServerDiagnosticsRefreshResult {
    ok: boolean;
    message: string;
    serverIds: string[];
}

export interface LanguageToolStatus {
    id: string;
    label: string;
    languages: string[];
    installed: boolean;
    supported: boolean;
    version?: string;
    catalogVersion?: string;
    updateAvailable: boolean;
    requiredBy: string[];
    missingDependencies: string[];
    size?: number;
    detail: string;
}

export interface LanguageDiagnostic {
    id: string;
    path: string;
    message: string;
    line: number;
    column: number;
    endLine?: number;
    endColumn?: number;
    code?: string | number;
    severity: "error" | "warning" | "info" | "hint";
    source: string | null;
}

export interface LanguageDiagnosticsEvent {
    rootPath: string;
    filePath: string;
    serverId: string;
    diagnostics: LanguageDiagnostic[];
}

export interface LanguageLogEvent {
    rootPath: string;
    serverId: string;
    level: "info" | "error";
    message: string;
}

export interface LanguagesGetServersRequest {
    rootPath?: string;
    languageId?: string;
}

export interface LanguagesStartRequest {
    rootPath?: string;
    languageId?: string;
}

export interface LanguagesStopRequest {
    rootPath?: string;
}

export interface LanguagesRefreshDiagnosticsRequest {
    rootPath?: string;
}

export interface LanguagesActionResult {
    ok: boolean;
    message: string;
}

export interface LanguagesDisposable {
    dispose(): void;
}

export interface LanguagesRegistry {
    // Workspace queries, lifecycle actions, diagnostics refreshes, and events
    // are scoped to the renderer window that invoked the extension. Main
    // validates requests and routes work back to that renderer so extensions
    // never receive child processes or DOM handles. Managed tool installation
    // stays in the Language Tools modal.
    getServers(
        request?: LanguagesGetServersRequest,
    ): Promise<LanguageServerStatus[]>;
    start(request?: LanguagesStartRequest): Promise<LanguageServerLifecycleResult>;
    stop(request?: LanguagesStopRequest): Promise<LanguageServerLifecycleResult>;
    refreshDiagnostics(
        request?: LanguagesRefreshDiagnosticsRequest,
    ): Promise<LanguageServerDiagnosticsRefreshResult>;
    listTools(): Promise<LanguageToolStatus[]>;
    onDiagnostics(
        listener: (event: LanguageDiagnosticsEvent) => void,
    ): LanguagesDisposable;
    onLog(listener: (event: LanguageLogEvent) => void): LanguagesDisposable;
    openLanguageTools(): Promise<LanguagesActionResult>;
}
