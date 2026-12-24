/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, type MutableRefObject } from "react";
import * as monaco from "monaco-editor";
import { isLargeDocumentModel } from "@axon-editor/shared/editor/documents/largeDocument";
import { type EditorNavigationTarget } from "../../layout/navigation/navigation";
import { detectLanguageServerLanguage } from "../../buffer/loading/monacoModels";

interface UseJumpToDefinitionOptions {
    editorRef: MutableRefObject<monaco.editor.IStandaloneCodeEditor | null>;
    filePath: string;
    folderPath: string | null;
    onOpenNavigationTarget?: (
        target: Omit<EditorNavigationTarget, "id">,
    ) => void;
}

export const useJumpToDefinition = ({
    editorRef,
    filePath,
    folderPath,
    onOpenNavigationTarget,
}: UseJumpToDefinitionOptions) =>
    useCallback(async () => {
        const editor = editorRef.current;
        const model = editor?.getModel();
        const position = editor?.getPosition();
        if (!editor || !model || !position || !folderPath) return false;
        if (isLargeDocumentModel(model)) return false;

        const languageId = detectLanguageServerLanguage(filePath);
        if (languageId === "plaintext") return false;

        try {
            const request = {
                folderPath,
                filePath,
                languageId,
                content: model.getValue(),
                line: position.lineNumber,
                column: position.column,
            };

            await window.axon.syncLanguageServerDocument(request);
            const result =
                await window.axon.getLanguageServerDefinitions(request);
            const firstLocation = result.ok ? result.locations[0] : null;
            if (!firstLocation) return false;

            // The command palette and keyboard shortcut should jump like an editor,
            // not require the user to open Monaco's peek widget and click the target
            // manually. I ask the LSP directly, then hand the resolved file/range to
            // Axon's tab navigation so unopened target files are mounted before the
            // reveal happens.
            onOpenNavigationTarget?.({
                path: firstLocation.filePath,
                line: firstLocation.range.start.line + 1,
                column: firstLocation.range.start.character + 1,
                length: Math.max(
                    1,
                    firstLocation.range.end.character -
                        firstLocation.range.start.character,
                ),
            });
            return true;
        } catch (err) {
            console.error("failed to jump to definition:", err);
            return false;
        }
    }, [editorRef, filePath, folderPath, onOpenNavigationTarget]);

interface UseSyncDocumentWithLanguageServerOptions {
    editorRef: MutableRefObject<monaco.editor.IStandaloneCodeEditor | null>;
    filePathRef: MutableRefObject<string>;
    lspSyncTimerRef: MutableRefObject<number | null>;
    folderPath: string | null;
}

export const useSyncDocumentWithLanguageServer = ({
    editorRef,
    filePathRef,
    lspSyncTimerRef,
    folderPath,
}: UseSyncDocumentWithLanguageServerOptions) =>
    useCallback(() => {
        if (!folderPath) return;
        const languageId = detectLanguageServerLanguage(filePathRef.current);
        if (languageId === "plaintext") return;

        // Diagnostics are pushed by the language server after it sees the latest
        // in-memory document. I debounce the full-text sync because users can
        // type many edits in a burst, and sending every single keystroke through
        // IPC would make the editor feel heavier without producing more useful
        // diagnostics.
        if (lspSyncTimerRef.current) {
            window.clearTimeout(lspSyncTimerRef.current);
        }
        lspSyncTimerRef.current = window.setTimeout(() => {
            const model = editorRef.current?.getModel();
            if (!model || model.isDisposed() || isLargeDocumentModel(model))
                return;
            void window.axon.syncLanguageServerDocument({
                folderPath,
                filePath: filePathRef.current,
                languageId,
                content: model.getValue(),
            });
        }, 320);
    }, [editorRef, filePathRef, lspSyncTimerRef, folderPath]);
