/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as monaco from "monaco-editor";
import {
    type VimEditorAdapter,
    type VimPosition,
    type VimRange,
    type VimRegister,
    type VimSelection,
} from "../contract/vimTypes";

const VIM_EDIT_SOURCE = "axon-vim";

const toMonacoPosition = (position: VimPosition) => ({
    lineNumber: position.line,
    column: position.column,
});

const toMonacoSelection = (selection: VimSelection) =>
    new monaco.Selection(
        selection.anchor.line,
        selection.anchor.column,
        selection.active.line,
        selection.active.column,
    );

// The adapter keeps the unnamed register beside the editor instance instead of
// in global state. Split panes can then yank and paste independently, and the
// register disappears with the pane instead of leaking between workspaces.
export const createMonacoVimAdapter = (
    editor: monaco.editor.IStandaloneCodeEditor,
): VimEditorAdapter => {
    let register: VimRegister = { text: "", linewise: false };

    const getModel = () => {
        const model = editor.getModel();
        return model && !model.isDisposed() ? model : null;
    };

    const reveal = (position: VimPosition) => {
        editor.revealPositionInCenterIfOutsideViewport(
            toMonacoPosition(position),
        );
    };

    return {
        getLineCount: () => getModel()?.getLineCount() ?? 1,
        getLine: (line) => getModel()?.getLineContent(line) ?? "",
        getPosition: () => {
            const position = editor.getPosition();
            return position
                ? {
                      line: position.lineNumber,
                      column: position.column,
                  }
                : { line: 1, column: 1 };
        },
        getSelection: () => {
            const selection = editor.getSelection();
            if (!selection) return null;
            return {
                anchor: {
                    line: selection.selectionStartLineNumber,
                    column: selection.selectionStartColumn,
                },
                active: {
                    line: selection.positionLineNumber,
                    column: selection.positionColumn,
                },
            };
        },
        setPosition: (position) => {
            editor.setPosition(toMonacoPosition(position));
            reveal(position);
        },
        setSelection: (selection) => {
            editor.setSelection(toMonacoSelection(selection));
            reveal(selection.active);
        },
        applyEdit: (
            range: VimRange,
            text: string,
            cursor: VimPosition,
            options,
        ) => {
            const model = getModel();
            const isReadOnly = editor.getOption(
                monaco.editor.EditorOption.readOnly,
            );
            if (!model || isReadOnly) return;

            const editRange = new monaco.Range(
                range.start.line,
                range.start.column,
                range.end.line,
                range.end.column,
            );
            // Each Vim command should undo as its own step rather than merging
            // with the next keystroke's edit. The surrounding stops make that
            // boundary explicit for Monaco's undo stack.
            editor.pushUndoStop();
            editor.executeEdits(VIM_EDIT_SOURCE, [
                {
                    range: editRange,
                    text,
                    forceMoveMarkers: true,
                },
            ]);
            editor.pushUndoStop();
            if (options?.selection) {
                editor.setSelection(toMonacoSelection(options.selection));
                reveal(options.selection.active);
            } else {
                editor.setPosition(toMonacoPosition(cursor));
                reveal(cursor);
            }
        },
        undo: () => {
            editor.trigger(VIM_EDIT_SOURCE, "undo", null);
        },
        redo: () => {
            editor.trigger(VIM_EDIT_SOURCE, "redo", null);
        },
        getRegister: () => ({ ...register }),
        setRegister: (next) => {
            register = { ...next };
        },
        getTabSize: () => getModel()?.getOptions().tabSize ?? 2,
        getInsertSpaces: () => getModel()?.getOptions().insertSpaces ?? true,
        isReadOnly: () =>
            Boolean(editor.getOption(monaco.editor.EditorOption.readOnly)),
    };
};
