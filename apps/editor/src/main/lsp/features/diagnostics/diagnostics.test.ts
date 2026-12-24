/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import url from "url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type LanguageServerSession } from "../../session/session";
import {
    normalizeDiagnosticProvider,
    pullDocumentLanguageServerDiagnostics,
    refreshWorkspaceLanguageServerDiagnosticsForSessions,
} from "./diagnostics";

const sessionMocks = vi.hoisted(() => ({
    emitLanguageServerLog: vi.fn(),
    requestLanguageServer: vi.fn(),
}));

vi.mock("electron", () => ({
    BrowserWindow: {
        getAllWindows: () => [],
    },
}));

vi.mock("../../session/session", () => sessionMocks);

const createSession = (
    overrides: Partial<LanguageServerSession> = {},
): LanguageServerSession =>
    ({
        id: "typescript",
        folderPath: "/workspace",
        initialized: true,
        disposed: false,
        diagnosticProvider: {
            interFileDependencies: true,
            workspaceDiagnostics: true,
        },
        syncedDocuments: new Map(),
        ...overrides,
    }) as LanguageServerSession;

describe("LSP diagnostics transport", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("normalizes workspace and document pull capabilities", () => {
        expect(
            normalizeDiagnosticProvider({
                capabilities: {
                    diagnosticProvider: {
                        identifier: "ts",
                        interFileDependencies: true,
                        workspaceDiagnostics: true,
                    },
                },
            }),
        ).toEqual({
            identifier: "ts",
            interFileDependencies: true,
            workspaceDiagnostics: true,
        });
        expect(normalizeDiagnosticProvider({ capabilities: {} })).toBeNull();
    });

    it("pulls workspace diagnostics when the server advertises workspace support", async () => {
        const session = createSession();
        sessionMocks.requestLanguageServer.mockResolvedValue({
            items: [
                {
                    kind: "full",
                    uri: url.pathToFileURL("/workspace/src/app.ts").toString(),
                    items: [
                        {
                            message: "Cannot assign string to number",
                            severity: 1,
                            source: "typescript",
                            range: {
                                start: { line: 1, character: 2 },
                                end: { line: 1, character: 8 },
                            },
                        },
                    ],
                },
            ],
        });

        const result =
            await refreshWorkspaceLanguageServerDiagnosticsForSessions(
                [session],
                "/workspace",
            );

        expect(result.serverIds).toEqual(["typescript"]);
        expect(sessionMocks.requestLanguageServer).toHaveBeenCalledWith(
            session,
            "workspace/diagnostic",
            { previousResultIds: [] },
            expect.any(Number),
        );
    });

    it("pulls open document diagnostics for providers without workspace support", async () => {
        const uri = url.pathToFileURL("/workspace/src/app.ts").toString();
        const session = createSession({
            diagnosticProvider: {
                interFileDependencies: false,
                workspaceDiagnostics: false,
            },
            syncedDocuments: new Map([
                [uri, { version: 1, languageId: "typescript" }],
            ]),
        });
        sessionMocks.requestLanguageServer.mockResolvedValue({
            kind: "full",
            items: [
                {
                    message: "Unused variable",
                    severity: 2,
                    range: {
                        start: { line: 0, character: 0 },
                        end: { line: 0, character: 3 },
                    },
                },
            ],
        });

        const pulled = await pullDocumentLanguageServerDiagnostics(
            session,
            "/workspace/src/app.ts",
            uri,
        );
        const refreshed =
            await refreshWorkspaceLanguageServerDiagnosticsForSessions(
                [session],
                "/workspace",
            );

        expect(pulled).toBe(true);
        expect(refreshed.serverIds).toEqual(["typescript"]);
        expect(sessionMocks.requestLanguageServer).toHaveBeenCalledWith(
            session,
            "textDocument/diagnostic",
            { textDocument: { uri } },
            expect.any(Number),
        );
    });
});
