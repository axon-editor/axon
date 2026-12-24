/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type * as monaco from "monaco-editor";
import {
    clearPaneEditorViewStates,
    rememberEditorViewState,
    restoreEditorViewState,
} from "../../../lib/buffer/viewState/editorViewState";

const createState = (label: string) =>
    ({ label }) as unknown as monaco.editor.ICodeEditorViewState;

const createEditor = (state: monaco.editor.ICodeEditorViewState) => {
    const restoreViewState = vi.fn();
    return {
        editor: {
            saveViewState: () => state,
            restoreViewState,
        } as unknown as monaco.editor.IStandaloneCodeEditor,
        restoreViewState,
    };
};

describe("editor view state storage", () => {
    it("keeps separate pane states and uses the file fallback for a new split", () => {
        const filePath = "/workspace/shared.ts";
        const firstState = createState("first");
        const secondState = createState("second");
        const first = createEditor(firstState);
        const second = createEditor(secondState);

        rememberEditorViewState("pane-one", filePath, first.editor);

        const splitEditor = createEditor(firstState);
        restoreEditorViewState("pane-two", filePath, splitEditor.editor);
        expect(splitEditor.restoreViewState).toHaveBeenCalledWith(firstState);

        rememberEditorViewState("pane-two", filePath, second.editor);
        restoreEditorViewState("pane-one", filePath, first.editor);
        restoreEditorViewState("pane-two", filePath, second.editor);

        expect(first.restoreViewState).toHaveBeenCalledWith(firstState);
        expect(second.restoreViewState).toHaveBeenCalledWith(secondState);
    });

    it("clears pane specific state without dropping the file reopen fallback", () => {
        const filePath = "/workspace/closed.ts";
        const state = createState("saved");
        const source = createEditor(state);
        rememberEditorViewState("pane-closing", filePath, source.editor);

        clearPaneEditorViewStates("pane-closing");
        const reopened = createEditor(state);
        restoreEditorViewState("pane-fresh", filePath, reopened.editor);

        expect(reopened.restoreViewState).toHaveBeenCalledWith(state);
    });
});
