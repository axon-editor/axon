/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    TestDiscoveryResult,
    TestFinishedEvent,
    TestOutputEvent,
    TestProvider,
    TestRunRequest,
    TestStopRequest,
} from "@axon/testing-api";

export type {
    TestDiscoveryResult,
    TestFinishedEvent,
    TestOutputEvent,
    TestProvider,
    TestRunRequest,
    TestStopRequest,
};

export type TestingApiHostPayload =
    | { operation: "discover"; request: { rootPath?: string } }
    | { operation: "run"; request: TestRunRequest }
    | { operation: "stop"; request: TestStopRequest }
    | { operation: "openTestExplorer" };

export type TestingApiHostRequest = TestingApiHostPayload & {
    requestId: string;
};

export interface TestingApiHostResult {
    ok: boolean;
    message: string;
    discovery?: TestDiscoveryResult;
    run?: {
        runId: string | null;
        provider: TestProvider | null;
        label?: string;
        targetId?: string | null;
    };
    stopped?: number;
}

export interface TestingApiHostResponse {
    requestId: string;
    result: TestingApiHostResult;
}

export type TestingApiEventMessage =
    | { event: "test-output"; payload: TestOutputEvent }
    | { event: "test-finished"; payload: TestFinishedEvent };
