/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import path from "path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ipcHandlers = new Map<string, (...args: any[]) => unknown>();
const featureMocks = vi.hoisted(() => ({
    executeLanguageServerCommand: vi.fn(),
    formatLanguageServerDocument: vi.fn(),
    getLanguageServerCodeActions: vi.fn(),
    getLanguageServerCompletions: vi.fn(),
    getLanguageServerDefinitions: vi.fn(),
    getLanguageServerHover: vi.fn(),
    getLanguageServerReferences: vi.fn(),
    getLanguageServerSemanticTokens: vi.fn(),
    getLanguageServerSignatureHelp: vi.fn(),
    getLanguageServerStatus: vi.fn(),
    refreshWorkspaceLanguageServerDiagnostics: vi.fn(),
    renameLanguageServerSymbol: vi.fn(),
    resolveLanguageServerCompletionItem: vi.fn(),
    startLanguageServerForLanguage: vi.fn(),
    startRelevantLanguageServers: vi.fn(),
    stopRelevantLanguageServers: vi.fn(),
    syncDocumentWithLanguageServer: vi.fn(),
}));
const settingsMocks = vi.hoisted(() => ({
    readSettingsForFolder: vi.fn(async () => ({
        lsp: { enabled: true },
        editor: { prettierIndentationEnabled: false },
    })),
}));

vi.mock("electron", () => ({
    ipcMain: {
        handle: vi.fn(
            (channel: string, handler: (...args: any[]) => unknown) => {
                ipcHandlers.set(channel, handler);
            },
        ),
    },
}));
vi.mock("../features", () => featureMocks);
vi.mock("../../settings/store/io", () => ({
    readSettingsForFolder: settingsMocks.readSettingsForFolder,
}));

import { registerLspHandlers } from "./handlers";

function createCapabilities() {
    return {
        assertRoot: vi.fn(
            (_rendererId: number, folderPath: string) => folderPath,
        ),
        assertReadablePath: vi.fn(
            (_rendererId: number, filePath: string) => filePath,
        ),
        assertWritablePath: vi.fn(
            (_rendererId: number, filePath: string) => filePath,
        ),
        authorizeReadOnlyFile: vi.fn(
            (_rendererId: number, filePath: string) => filePath,
        ),
    };
}

describe("language server IPC capabilities", () => {
    beforeEach(() => {
        ipcHandlers.clear();
        vi.clearAllMocks();
    });

    it("authorizes both the workspace and document before hover reaches an LSP", async () => {
        const capabilities = createCapabilities();
        featureMocks.getLanguageServerHover.mockResolvedValue({
            ok: true,
            contents: [],
        });
        registerLspHandlers(capabilities as any);
        const folderPath = process.cwd();
        const filePath = path.join(folderPath, "package.json");

        await ipcHandlers.get("lsp:hover")!(
            { sender: { id: 41 } },
            { folderPath, filePath, languageId: "json", line: 0, character: 0 },
        );

        expect(capabilities.assertRoot).toHaveBeenCalledWith(41, folderPath);
        expect(capabilities.assertReadablePath).toHaveBeenCalledWith(
            41,
            filePath,
        );
        expect(featureMocks.getLanguageServerHover).toHaveBeenCalledWith(
            expect.objectContaining({ folderPath, filePath }),
        );
    });

    it("grants exact read-only capabilities to external definition results", async () => {
        const capabilities = createCapabilities();
        const externalDefinition = "/sdk/types/library.d.ts";
        featureMocks.getLanguageServerDefinitions.mockResolvedValue({
            ok: true,
            locations: [
                { filePath: externalDefinition, line: 2, character: 1 },
            ],
        });
        registerLspHandlers(capabilities as any);
        const folderPath = process.cwd();

        await ipcHandlers.get("lsp:definition")!(
            { sender: { id: 42 } },
            {
                folderPath,
                filePath: path.join(folderPath, "package.json"),
                languageId: "json",
                line: 0,
                character: 0,
            },
        );

        expect(capabilities.authorizeReadOnlyFile).toHaveBeenCalledWith(
            42,
            externalDefinition,
        );
    });

    it("authorizes the workspace before refreshing pull diagnostics", async () => {
        const capabilities = createCapabilities();
        featureMocks.refreshWorkspaceLanguageServerDiagnostics.mockResolvedValue(
            {
                ok: true,
                message: "Requested diagnostics from typescript.",
                serverIds: ["typescript"],
            },
        );
        registerLspHandlers(capabilities as any);
        const folderPath = process.cwd();

        const result = await ipcHandlers.get("lsp:refreshDiagnostics")!(
            { sender: { id: 44 } },
            folderPath,
        );

        expect(capabilities.assertRoot).toHaveBeenCalledWith(44, folderPath);
        expect(
            featureMocks.refreshWorkspaceLanguageServerDiagnostics,
        ).toHaveBeenCalledWith(folderPath);
        expect(result).toEqual({
            ok: true,
            message: "Requested diagnostics from typescript.",
            serverIds: ["typescript"],
        });
    });

    it("passes the project Prettier indentation preference to formatting", async () => {
        settingsMocks.readSettingsForFolder.mockResolvedValueOnce({
            lsp: { enabled: true },
            editor: { prettierIndentationEnabled: true },
        });
        featureMocks.formatLanguageServerDocument.mockResolvedValue({
            ok: true,
            edits: [],
        });
        const capabilities = createCapabilities();
        registerLspHandlers(capabilities as any);
        const folderPath = process.cwd();
        const filePath = path.join(folderPath, "sample.ts");

        await ipcHandlers.get("lsp:format")!(
            { sender: { id: 45 } },
            {
                folderPath,
                filePath,
                languageId: "typescript",
                content: "const value = 1;\n",
                tabSize: 2,
                insertSpaces: true,
            },
        );

        expect(featureMocks.formatLanguageServerDocument).toHaveBeenCalledWith(
            expect.objectContaining({ folderPath, filePath }),
            { prettierIndentationEnabled: true },
        );
    });

    it("rejects rename edits that escape the renderer's writable paths", async () => {
        const capabilities = createCapabilities();
        const escapedPath = "/outside/rewritten.ts";
        capabilities.assertWritablePath.mockImplementation(
            (_rendererId: number, filePath: string) => {
                if (filePath === escapedPath)
                    throw new Error("outside workspace");
                return filePath;
            },
        );
        featureMocks.renameLanguageServerSymbol.mockResolvedValue({
            ok: true,
            edits: { [escapedPath]: [] },
        });
        registerLspHandlers(capabilities as any);
        const folderPath = process.cwd();

        await expect(
            ipcHandlers.get("lsp:rename")!(
                { sender: { id: 43 } },
                {
                    folderPath,
                    filePath: path.join(folderPath, "package.json"),
                    languageId: "typescript",
                    line: 0,
                    character: 0,
                    newName: "renamed",
                },
            ),
        ).rejects.toThrow("outside workspace");
    });
});
