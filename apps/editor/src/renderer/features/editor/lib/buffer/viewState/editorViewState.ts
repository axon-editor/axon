/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Per-pane Monaco view state storage.
// Monaco models are shared across split panes, but scroll position, folding,
// and cursor state belong to the editor widget. Keeping those states in a
// module map lets a pane unmount for maximize or tab movement and restore the
// exact viewport when it mounts again.
import type * as monaco from "monaco-editor";

type EditorViewState = monaco.editor.ICodeEditorViewState;

const paneViewStates = new Map<string, EditorViewState>();
const fileViewStates = new Map<string, EditorViewState>();
const MAX_VIEW_STATES = 200;

const getPaneViewStateKey = (paneId: string, filePath: string) =>
    `${paneId}\u0000${filePath}`;

const trimViewStateMap = (states: Map<string, EditorViewState>) => {
    // Long sessions can close many tabs. View states are small, but bounding the
    // maps prevents unbounded growth without needing a cleanup hook on every tab
    // close path, including extension-driven closes.
    while (states.size > MAX_VIEW_STATES) {
        const oldestKey = states.keys().next().value;
        if (oldestKey === undefined) break;
        states.delete(oldestKey);
    }
};

// Save both the pane-specific state and the last state for the file. The file
// fallback is what lets a newly split pane open the same file at the user's
// current line, while pane-specific entries keep separate splits independent
// after that first mount.
export const rememberEditorViewState = (
    paneId: string,
    filePath: string,
    editor: monaco.editor.IStandaloneCodeEditor,
) => {
    const state = editor.saveViewState();
    if (!state) return;
    const paneKey = getPaneViewStateKey(paneId, filePath);
    paneViewStates.delete(paneKey);
    paneViewStates.set(paneKey, state);
    fileViewStates.delete(filePath);
    fileViewStates.set(filePath, state);
    trimViewStateMap(paneViewStates);
    trimViewStateMap(fileViewStates);
};

// Callers must invoke this after the editor has a model attached. Monaco
// ignores restoreViewState while the widget has no model, and applying it too
// early would silently drop the saved scroll position.
export const restoreEditorViewState = (
    paneId: string,
    filePath: string,
    editor: monaco.editor.IStandaloneCodeEditor,
) => {
    const state =
        paneViewStates.get(getPaneViewStateKey(paneId, filePath)) ??
        fileViewStates.get(filePath);
    if (!state) return;
    editor.restoreViewState(state);
};

// Closing a pane drops its independent view states, while the file fallback
// entries remain available so reopening the same file still feels continuous.
export const clearPaneEditorViewStates = (paneId: string) => {
    const prefix = `${paneId}\u0000`;
    for (const key of [...paneViewStates.keys()]) {
        if (key.startsWith(prefix)) paneViewStates.delete(key);
    }
};
