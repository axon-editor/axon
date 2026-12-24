/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, type RefObject } from "react";
import type * as monaco from "monaco-editor";
import { type EditorSettings } from "@axon-editor/shared/core/settings";
import { createEditorFormattingOptions } from "../../formatting/editorFormattingOptions";

type EditorIndentationSettings = Pick<
    EditorSettings,
    "detectIndentation" | "insertSpaces" | "tabSize"
>;

export const applyEditorIndentation = (
    model: monaco.editor.ITextModel,
    editorSettings: EditorIndentationSettings,
) => {
    if (editorSettings.detectIndentation) {
        model.detectIndentation(
            editorSettings.insertSpaces,
            editorSettings.tabSize,
        );
        return;
    }

    // Fixed mode still has to learn the width of existing space indentation.
    // Monaco places indent guides at multiples of the model's indentSize, so a
    // fixed 4-space indentSize draws 2-space TS/TSX guides at the wrong columns.
    // Detect once, read the guessed space width, then restore the user's fixed
    // tab width and spaces choice. Tab-indented Go files keep the fixed tab width
    // because the detector reports insertSpaces false for them.
    const fixedTabSize = editorSettings.tabSize;
    const fixedInsertSpaces = editorSettings.insertSpaces;
    model.detectIndentation(fixedInsertSpaces, fixedTabSize);
    const detected = model.getOptions();
    model.updateOptions({
        tabSize: fixedTabSize,
        indentSize: detected.insertSpaces ? detected.tabSize : fixedTabSize,
        insertSpaces: fixedInsertSpaces,
    });
};

export function useEditorIndentationSettings(
    editorRef: RefObject<monaco.editor.IStandaloneCodeEditor | null>,
    editorSettings: EditorSettings,
    editorReadyNonce: number,
    loading: boolean,
    visible: boolean,
) {
    useEffect(() => {
        const editor = editorRef.current;
        const model = editor?.getModel();
        if (!editor || !model || model.isDisposed()) return;

        // I update the mounted Monaco instance directly because
        // @monaco-editor/react applies construction options reliably on mount, but
        // Monaco owns the live editor afterward. This keeps Settings previews and
        // saved values working without recreating the current tab or window.
        editor.updateOptions(createEditorFormattingOptions(editorSettings));
        if (visible) {
            editor.layout();
            editor.render(true);
        }

        // I apply indentation to the shared text model because Monaco does not
        // store it on an individual editor widget. This keeps split panes
        // consistent and prevents file detection from overriding a fixed tab width.
        applyEditorIndentation(model, editorSettings);
    }, [editorReadyNonce, editorRef, editorSettings, loading, visible]);
}
