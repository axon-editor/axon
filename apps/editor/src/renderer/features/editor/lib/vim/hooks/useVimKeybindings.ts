/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type RefObject,
} from "react";
import * as monaco from "monaco-editor";
import { type VimMode } from "@axon-editor/shared/editor/vim/vimMode";
import { type VimEditorAdapter } from "../contract/vimTypes";
import {
    handleVimKey,
    resetVimEditorState,
    type VimKeyInput,
} from "../engine/vimEngine";
import { createVimState, type VimState } from "../engine/vimState";
import { clampNormalPosition } from "../keymap/vimMotions";
import { createMonacoVimAdapter } from "../monaco/monacoVimAdapter";

interface UseVimKeybindingsOptions {
    editorRef: RefObject<monaco.editor.IStandaloneCodeEditor | null>;
    filePath: string;
    visible: boolean;
    editorReadyNonce: number;
    enabled: boolean;
    onModeChange?: (filePath: string, mode: VimMode) => void;
}

// Monaco switches between its legacy textarea and the native EditContext API
// depending on Chromium support. Electron 42 exposes EditContext, so checking
// only textarea.inputarea silently ignored every key in Normal mode and let
// Monaco type the command characters into the document.
const EDITOR_INPUT_SELECTOR =
    "textarea.inputarea, .native-edit-context, textarea.ime-text-area";

const isEditorInputTarget = (
    editor: monaco.editor.IStandaloneCodeEditor,
    target: EventTarget | null,
) => {
    if (!(target instanceof Element)) return false;
    const domNode = editor.getDomNode();
    if (!domNode || !domNode.contains(target)) return false;
    return Boolean(target.closest(EDITOR_INPUT_SELECTOR));
};

// Monaco owns the editor widget and its hidden textarea, so Vim keys have to
// attach at the DOM boundary to stop plain characters before Monaco inserts
// them. Insert mode deliberately lets every ordinary key continue through.
export const useVimKeybindings = ({
    editorRef,
    filePath,
    visible,
    editorReadyNonce,
    enabled,
    onModeChange,
}: UseVimKeybindingsOptions) => {
    const [mode, setMode] = useState<VimMode>("normal");
    const stateRef = useRef<VimState>(createVimState());
    const adapterRef = useRef<VimEditorAdapter | null>(null);
    const onModeChangeRef = useRef(onModeChange);
    onModeChangeRef.current = onModeChange;

    // Leaving a visual mode must collapse the Monaco selection as well as the
    // state machine. Without the explicit setPosition call, a hidden tab or a
    // sidebar click can leave the old selection highlight alive and make the
    // next file feel stuck in Visual mode even though the state says Normal.
    const resetEditorMode = useCallback((adapter: VimEditorAdapter) => {
        const state = stateRef.current;
        const position = clampNormalPosition(
            adapter,
            state.visualActive ??
                state.visualAnchor ??
                adapter.getPosition(),
        );
        resetVimEditorState(state);
        adapter.setPosition(position);
        setMode("normal");
    }, []);

    useEffect(() => {
        if (!enabled) {
            resetVimEditorState(stateRef.current);
            setMode("normal");
            return;
        }

        const editor = editorRef.current;
        const domNode = editor?.getDomNode();
        if (!editor || !domNode) return;

        const adapter = createMonacoVimAdapter(editor);
        adapterRef.current = adapter;
        resetVimEditorState(stateRef.current);
        setMode("normal");

        const syncMode = () => {
            const nextMode = stateRef.current.mode;
            setMode((previous) =>
                previous === nextMode ? previous : nextMode,
            );
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented) return;
            if (!isEditorInputTarget(editor, event.target)) return;

            const input: VimKeyInput = {
                key: event.key,
                code: event.code,
                ctrlKey: event.ctrlKey,
                metaKey: event.metaKey,
                altKey: event.altKey,
                shiftKey: event.shiftKey,
                isComposing: event.isComposing,
            };
            const result = handleVimKey(stateRef.current, adapter, input);
            if (!result.handled) return;
            if (result.preventDefault) event.preventDefault();
            event.stopPropagation();
            syncMode();
        };

        const handleFocusOut = () => {
            resetEditorMode(adapter);
        };

        const blurDisposable = editor.onDidBlurEditorText(() => {
            resetEditorMode(adapter);
        });

        domNode.addEventListener("keydown", handleKeyDown, true);
        domNode.addEventListener("focusout", handleFocusOut);
        return () => {
            domNode.removeEventListener("keydown", handleKeyDown, true);
            domNode.removeEventListener("focusout", handleFocusOut);
            blurDisposable.dispose();
            adapterRef.current = null;
            resetVimEditorState(stateRef.current);
            setMode("normal");
        };
    }, [editorReadyNonce, editorRef, enabled, resetEditorMode]);

    useEffect(() => {
        if (visible || !enabled) return;
        if (adapterRef.current) {
            resetEditorMode(adapterRef.current);
            return;
        }
        resetVimEditorState(stateRef.current);
        setMode("normal");
    }, [enabled, resetEditorMode, visible]);

    useEffect(() => {
        if (!enabled || !visible) return;
        onModeChangeRef.current?.(filePath, mode);
    }, [enabled, filePath, mode, visible]);

    return mode;
};
