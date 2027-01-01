/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect } from "react";
import {
    AXON_COMMANDS,
    type AxonCommand,
} from "../../../../shared/commands/commands";
import { type AxonSettings } from "../../../../shared/core/settings";
import { settingsFromEditorFontZoomShortcut } from "./fontZoom";
import { announceZenCommand } from "../../../../shared/commands/zenCommandLine";
import { AXON_ZEN_WORKSPACE_TREE_EVENT } from "../../../../shared/commands/zenWorkspaceTree";

function isZenShortcut(event: KeyboardEvent) {
    return (event.metaKey || event.ctrlKey) && !event.altKey;
}

interface GlobalEditorShortcutsOptions {
    settings: AxonSettings;
    zenMode: boolean;
    runCommand: (command: AxonCommand) => void;
    onSaveSettings: (
        settings: AxonSettings,
        options?: { announce?: boolean },
    ) => void | Promise<unknown>;
    onSetZenMode: (enabled: boolean) => void;
}

function isEditableShortcutTarget(target: EventTarget | null) {
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest(".monaco-editor")) return false;

    return Boolean(
        target.closest(
            "input, textarea, select, [contenteditable='true'], [contenteditable='']",
        ),
    );
}

export function isTerminalShortcutTarget(target: EventTarget | null) {
    return target instanceof Element && Boolean(target.closest(".xterm"));
}

// xterm only owns the keys a PTY can actually receive: Ctrl/Alt sequences and
// plain typing. The macOS Command key never reaches the PTY, so Cmd chords
// (Cmd+B, Cmd+S, Cmd+P, ...) are application shortcuts that must keep working
// while the terminal has focus. Ctrl chords stay with the terminal so Ctrl+T
// and Ctrl+R still reach programs like Codex and the shell.
export function isTerminalCommandChord(event: KeyboardEvent) {
    return (
        typeof window !== "undefined" &&
        window.axon?.platform === "darwin" &&
        event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
    );
}

function getEditorShortcutPath(target: EventTarget | null) {
    if (!(target instanceof HTMLElement)) return undefined;
    return target.closest<HTMLElement>("[data-axon-editor-path]")?.dataset
        .axonEditorPath;
}

export function useGlobalEditorShortcuts({
    settings,
    zenMode,
    runCommand,
    onSaveSettings,
    onSetZenMode,
}: GlobalEditorShortcutsOptions) {
    useEffect(() => {
        const handler = (event: KeyboardEvent) => {
            // xterm is an application input surface, not editor chrome. Once its
            // hidden textarea owns the event, Ctrl/Alt chords and plain keys must stay
            // available to the program running in the PTY: Ctrl+T opens Codex's
            // transcript, Ctrl+R searches shell history, and terminal TUIs define many
            // more. A single boundary here prevents Axon's capture-phase editor
            // bindings from consuming those keys before xterm can encode them. macOS
            // Cmd chords are exempt because the PTY never receives them.
            if (
                isTerminalShortcutTarget(event.target) &&
                !isTerminalCommandChord(event)
            ) {
                return;
            }

            // Alt/Option changes event.key on macOS layouts, so the physical
            // KeyV code is the only reliable way to match this chord everywhere.
            if (
                (event.metaKey || event.ctrlKey) &&
                event.altKey &&
                !event.shiftKey &&
                event.code === "KeyV"
            ) {
                event.preventDefault();
                void onSaveSettings(
                    {
                        ...settings,
                        editor: {
                            ...settings.editor,
                            vimModeEnabled: !settings.editor.vimModeEnabled,
                        },
                    },
                    { announce: false },
                );
                return;
            }

            const nextFontSettings = settingsFromEditorFontZoomShortcut(
                event,
                settings,
            );
            if (nextFontSettings) {
                event.preventDefault();
                void onSaveSettings(nextFontSettings, { announce: false });
                return;
            }

            // Match the physical Backslash key instead of event.key because Shift
            // changes the produced character on many layouts. Cmd/Ctrl+\ opens a
            // right split and adding Shift opens a stacked split below the pane.
            if (
                (event.metaKey || event.ctrlKey) &&
                !event.altKey &&
                event.code === "Backslash"
            ) {
                event.preventDefault();
                runCommand(
                    event.shiftKey
                        ? AXON_COMMANDS.SPLIT_EDITOR_DOWN
                        : AXON_COMMANDS.SPLIT_EDITOR_RIGHT,
                );
                return;
            }
            if (
                isZenShortcut(event) &&
                event.shiftKey &&
                event.key === "Enter"
            ) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.TOGGLE_PANE_MAXIMIZE);
                return;
            }

            if (event.key === "F12" && !event.shiftKey) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.GO_TO_DEFINITION);
                return;
            }
            if (event.key === "F12" && event.shiftKey) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.FIND_REFERENCES);
                return;
            }
            if (event.key === "F8" && !event.shiftKey) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.NEXT_PROBLEM);
                return;
            }
            if (event.key === "F8" && event.shiftKey) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.PREVIOUS_PROBLEM);
                return;
            }
            if ((event.metaKey || event.ctrlKey) && event.key === "p") {
                event.preventDefault();
                runCommand(AXON_COMMANDS.OPEN_COMMAND_PALETTE);
                return;
            }
            if (
                (event.metaKey || event.ctrlKey) &&
                !event.shiftKey &&
                event.key.toLowerCase() === "f"
            ) {
                if (isEditableShortcutTarget(event.target)) return;

                // Cmd/Ctrl+F should open Axon's editor find from the editor surface and
                // other non-text chrome, but it should not steal the shortcut from an
                // already-focused input such as the find box, command palette, settings
                // search, or any text field. The Monaco editor is the exception because
                // its hidden textarea is implementation detail; there we route to the
                // visible editor's find widget deliberately.
                event.preventDefault();
                window.dispatchEvent(
                    new CustomEvent("axon:openFind", {
                        detail: { path: getEditorShortcutPath(event.target) },
                    }),
                );
                return;
            }
            if (
                (event.metaKey || event.ctrlKey) &&
                !event.shiftKey &&
                event.key.toLowerCase() === "s"
            ) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.SAVE);
                return;
            }
            if (
                (event.metaKey || event.ctrlKey) &&
                event.shiftKey &&
                event.key.toLowerCase() === "f"
            ) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.OPEN_WORKSPACE_SEARCH);
                return;
            }
            if ((event.metaKey || event.ctrlKey) && event.key === "j") {
                event.preventDefault();
                runCommand(AXON_COMMANDS.TOGGLE_TERMINAL);
                if (zenMode) announceZenCommand("terminal");
                return;
            }
            if (
                (event.metaKey || event.ctrlKey) &&
                !event.shiftKey &&
                !event.altKey &&
                event.key === "["
            ) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.GO_BACK);
                return;
            }
            if (
                (event.metaKey || event.ctrlKey) &&
                !event.shiftKey &&
                !event.altKey &&
                event.key === "]"
            ) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.GO_FORWARD);
                return;
            }
            if (
                (event.metaKey || event.ctrlKey) &&
                !event.shiftKey &&
                event.key.toLowerCase() === "b"
            ) {
                event.preventDefault();

                if (zenMode) {
                    // Zen normally hides the full sidebar, so Cmd+B either opens the
                    // focused overlay or brings the complete sidebar back into the
                    // canvas. The setting owns that choice; the sidebar toggle already
                    // remembers its pre-Zen state and restores it on exit.
                    if (settings.editor.zenWorkspaceTreeSurface === "sidebar") {
                        runCommand(AXON_COMMANDS.TOGGLE_SIDEBAR);
                    } else {
                        window.dispatchEvent(
                            new CustomEvent(AXON_ZEN_WORKSPACE_TREE_EVENT),
                        );
                    }
                    announceZenCommand("files");
                    return;
                }

                runCommand(AXON_COMMANDS.TOGGLE_SIDEBAR);
                return;
            }
            if (isZenShortcut(event) && event.shiftKey && event.key === "A") {
                event.preventDefault();
                runCommand(AXON_COMMANDS.TOGGLE_AGENT_SIDEBAR);
                if (zenMode) announceZenCommand("agent");
                return;
            }
            if (isZenShortcut(event) && event.shiftKey && event.key === "M") {
                event.preventDefault();
                runCommand(AXON_COMMANDS.OPEN_PROBLEMS_PANEL);
                if (zenMode) announceZenCommand("problems");
                return;
            }
            if (isZenShortcut(event) && event.shiftKey && event.key === "U") {
                event.preventDefault();
                runCommand(AXON_COMMANDS.OPEN_OUTPUT_PANEL);
                if (zenMode) announceZenCommand("output");
                return;
            }
            if (isZenShortcut(event) && event.shiftKey && event.key === "T") {
                event.preventDefault();
                runCommand(AXON_COMMANDS.OPEN_TEST_EXPLORER);
                if (zenMode) announceZenCommand("tests");
                return;
            }
            if (
                (event.metaKey || event.ctrlKey) &&
                event.shiftKey &&
                event.key.toLowerCase() === "o"
            ) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.OPEN_FILE_OUTLINE);
                return;
            }
            if (
                (event.metaKey || event.ctrlKey) &&
                event.shiftKey &&
                event.key.toLowerCase() === "d"
            ) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.OPEN_DIFF_VIEW);
                return;
            }
            if (
                (event.metaKey || event.ctrlKey) &&
                event.shiftKey &&
                event.key.toLowerCase() === "g"
            ) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.OPEN_SOURCE_CONTROL);
                return;
            }
            if (
                (event.metaKey || event.ctrlKey) &&
                !event.shiftKey &&
                event.key === ","
            ) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.OPEN_SETTINGS);
                return;
            }
            if (
                (event.metaKey || event.ctrlKey) &&
                event.shiftKey &&
                (event.key === "," || event.key === "<")
            ) {
                event.preventDefault();
                runCommand(AXON_COMMANDS.OPEN_SETTINGS_JSON);
                return;
            }
            if (event.key === "Escape" && zenMode) {
                // Modals close on Escape through their own document listener. Let that
                // happen first so one Escape dismisses the overlay without also
                // dropping the user out of zen.
                if (document.querySelector(".axon-modal-overlay")) return;

                onSetZenMode(false);
            }
        };

        // Capture phase gives Axon first claim on editor-level shortcuts before
        // Chromium or Monaco can treat Cmd/Ctrl+Plus and Cmd/Ctrl+Minus as window
        // zoom. Without that ordering, the same shortcut can resize the whole app
        // instead of persisting the editor font size setting.
        window.addEventListener("keydown", handler, true);
        return () => window.removeEventListener("keydown", handler, true);
    }, [onSaveSettings, onSetZenMode, runCommand, settings, zenMode]);
}
