/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// LSP preload calls live in their own capability bridge so the renderer API can
// grow alongside the language-server feature instead of turning the shared
// preload object into a registry of unrelated IPC methods.
import { ipcRenderer } from "electron";
import { type LanguageServerDiagnosticsRefreshResult } from "../../shared/editor/language/lsp/lsp";

export const lspApiBridge = {
    refreshLanguageServerDiagnostics: (
        folderPath: string,
    ): Promise<LanguageServerDiagnosticsRefreshResult> =>
        ipcRenderer.invoke("lsp:refreshDiagnostics", folderPath),
};
