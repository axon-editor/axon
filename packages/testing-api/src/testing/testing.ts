/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Testing API contract. Extensions discover test providers and targets, start
// and stop runs, and subscribe to output and finish events with serializable
// values; Axon owns test discovery, command construction, process trees,
// Output routing, and the Test Explorer modal. This package is separate from
// the extension lifecycle contract so testing ownership stays with its own API.

export type TestProviderKind = "npm" | "go" | "pytest" | "django" | "cargo";
export type TestRunStatus =
    | "queued"
    | "running"
    | "passed"
    | "failed"
    | "stopped";

export interface TestProvider {
    id: string;
    kind: TestProviderKind;
    label: string;
    detail: string;
    rootPath: string;
    scriptName?: string;
    pythonPath?: string;
}

export interface TestItem {
    id: string;
    providerId: string;
    label: string;
    detail: string;
    path: string | null;
    kind: "suite" | "file" | "package" | "script";
}

export interface TestDiscoveryResult {
    ok: boolean;
    message: string;
    providers: TestProvider[];
    items: TestItem[];
}

export interface TestRunRequest {
    providerId: string;
    targetId?: string | null;
    rootPath?: string;
}

export interface TestRunResult {
    ok: boolean;
    message: string;
    runId: string | null;
    provider: TestProvider | null;
    label?: string;
    targetId?: string | null;
}

export interface TestStopRequest {
    runId?: string;
}

export interface TestStopResult {
    ok: boolean;
    message: string;
    stopped: number;
}

export interface TestOutputEvent {
    runId: string;
    providerId: string;
    label: string;
    rootPath: string;
    stream: "stdout" | "stderr" | "system";
    line: string;
}

export interface TestFinishedEvent {
    runId: string;
    providerId: string;
    label: string;
    rootPath: string;
    exitCode: number | null;
    signal: string | null;
    durationMs: number;
    status: Exclude<TestRunStatus, "queued" | "running">;
}

export interface TestingDisposable {
    dispose(): void;
}

export interface TestingActionResult {
    ok: boolean;
    message: string;
}

export interface TestingRegistry {
    // Queries, runs, stops, and events are scoped to the renderer window that
    // invoked the extension. Main validates requests and routes work back to
    // that renderer so extensions never receive child processes or DOM handles.
    discover(request?: { rootPath?: string }): Promise<TestDiscoveryResult>;
    run(request: TestRunRequest): Promise<TestRunResult>;
    stop(request?: TestStopRequest): Promise<TestStopResult>;
    onOutput(listener: (event: TestOutputEvent) => void): TestingDisposable;
    onFinished(
        listener: (event: TestFinishedEvent) => void,
    ): TestingDisposable;
    openTestExplorer(): Promise<TestingActionResult>;
}
