<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Neovim Mode

**Status:** Planned

Neovim Mode is a full-window editing experience in Axon inspired by Neovim and
NvChad. It replaces the normal Axon workbench with a focused editor layout:
file tree on the left, buffer/tabline at the top, the editor in the center,
and a statusline and command line at the bottom. Normal Axon chrome is hidden
while the mode is active.

The mode offers two editing engines:

- **Axon engine:** the default experience. It uses Axon's workspace, files,
  tabs, language intelligence, save flow, and Monaco editor, presented in a
  Neovim-style layout with modal editing keys and NvChad-inspired visuals.
- **Neovim engine:** a real Neovim session running full-window with a bundled
  NvChad configuration. Its files, buffers, plugins, and language servers are
  owned by Neovim and stay separate from Axon's own editor state.

The two engines share the same mode shell, but they do not synchronize buffers,
tabs, or workspace state.

## Goals

- Provide a complete full-window alternative to the standard Axon workbench
  rather than a theme, panel, or temporary chrome collapse.
- Deliver a polished NvChad-inspired look and feel with keyboard-first
  navigation.
- Make the Axon engine useful without any external installation while keeping
  Axon features such as workspace files, saving, LSP completion, diagnostics,
  and themes working.
- Make the real Neovim experience available without asking the user to install
  Neovim or configure NvChad manually.
- Keep entering and leaving the mode safe. Leaving restores the standard Axon
  workbench and its previous layout.

## Non-goals

- Running Neovim Lua or Vimscript plugins inside the Axon engine.
- Replacing the integrated terminal. The terminal remains available as its own
  Axon surface.
- Synchronizing Neovim buffers with Axon tabs or Axon language servers.
- Changing the standard Axon workbench while Neovim Mode is inactive.
- Reproducing every NvChad plugin or every Neovim option in the Axon engine.

## User experience

### Entering and leaving

- Neovim Mode is available from the command palette and a configurable
  keyboard shortcut.
- Entering the mode replaces the workbench with the full-window Neovim layout.
  The standard sidebar, toolbar, status bar, bottom panel, and agent sidebar
  are not shown.
- The mode always provides a reliable exit action that does not depend on the
  active engine or the user's Neovim configuration.
- Exiting returns to the standard Axon workbench with the previous layout,
  tabs, splits, panels, and scroll positions restored.

### Layout and appearance

- The layout follows the NvChad arrangement: file tree, buffer/tabline, editor,
  statusline, and command line.
- The statusline shows the active mode, file identity, and useful editor state
  such as the current position and dirty state.
- The command line displays messages, search prompts, and typed commands.
- Normal, Insert, Visual, and Command modes are visually distinct.
- The visual style uses NvChad-inspired colors, spacing, and status components
  while adapting to light and dark appearances.
- The editor remains fully usable at narrow and wide window sizes, and the
  file tree can be shown or hidden without leaving the mode.

### Axon engine

- Opens the active workspace and uses Axon's file tree, open files, save state,
  diagnostics, and language intelligence.
- Supports modal editing with the key behaviors users expect from Vim:
  - Normal, Insert, Visual, and Command modes.
  - Movement keys including arrow keys and common motions such as word, line,
    and file navigation.
  - Operators such as delete, change, and yank with common motions and text
    objects.
  - Counts, undo, redo, search, and the standard clipboard actions.
  - Common command-line actions such as write, quit the mode, open a file, and
    switch buffers.
- Typing, paste, input methods, mouse selection, and language-server completion
  continue to work in Insert mode.
- Switching to the Neovim engine and back does not lose unsaved edits in the
  Axon engine.

### Neovim engine

- Launches real Neovim in a full-window terminal surface with the bundled
  NvChad configuration.
- Starts in the active workspace folder by default. From there, Neovim can
  navigate to another project normally.
- Provides full Neovim keyboard, mouse, cursor-shape, clipboard, and color
  behavior, including the plugins configured by NvChad.
- Neovim's buffers, tabs, file tree, and language servers belong to Neovim and
  do not appear in Axon's tabs, sidebar, or Problems panel.
- If Neovim exits or fails to start, Axon shows a clear message and returns to
  the engine choice or the Axon engine instead of leaving a blank window.

### Packaging and installation

- Release packages include the Neovim executable for each supported platform
  and a bundled NvChad configuration, so users do not need to install either
  separately.
- Third-party licenses and notices for Neovim and NvChad are included with the
  application.
- The first Neovim launch may need network access to install NvChad plugins and
  language servers. The mode explains this before it happens and shows useful
  progress or failure states. A fully offline plugin cache is not required for
  the first release.
- The bundled Neovim version is pinned and updated through normal Axon
  releases.

## Requirements

### Functional requirements

- The mode can be entered and exited from the standard workbench without
  restarting the app.
- The Axon engine supports the listed modal editing keys, saving, undo/redo,
  search, clipboard, and LSP completion and diagnostics.
- The Neovim engine runs real Neovim with the bundled NvChad configuration and
  requires no separate user installation in packaged builds.
- Both engines show clear errors when a capability is unavailable, and the
  user can always return to the standard workbench.
- The standard Axon workbench is unchanged when Neovim Mode is inactive.

### Packaging requirements

- Supported release targets include macOS, Windows, and Linux.
- Packaged builds verify that the bundled Neovim executable runs and that the
  NvChad configuration is present before a release is published.
- Bundling Neovim and NvChad does not break existing language-server, core, or
  extension assets in the package.

### Safety requirements

- The Neovim engine follows the same workspace-trust expectations as Axon's
  terminal and extension execution surfaces.
- External links from either engine continue to follow Axon's existing link
  rules and do not navigate the workbench window to arbitrary pages.

## Implementation phases

### Phase 1: Full-window mode shell

- Add the dedicated full-window layout with the NvChad-inspired file tree,
  tabline, editor area, statusline, and command line.
- Render the Axon editor inside the shell using the active workspace and open
  files.
- Support entering, leaving, and restoring the standard workbench state.
- Add basic mode indicators and responsive layout behavior.

### Phase 2: Axon modal editing

- Add Normal, Insert, Visual, and Command modes to the Axon editor.
- Implement the planned motions, operators, text objects, counts, search, and
  common command-line actions.
- Keep saving, undo/redo, clipboard, mouse input, and language intelligence
  working alongside modal editing.
- Add tests for mode transitions, key commands, and save behavior.

### Phase 3: Real Neovim engine

- Add a full-window real Neovim surface with correct terminal input, rendering,
  resizing, clipboard, and focus handling.
- Add the engine switcher, exit behavior, and error recovery.
- Include the bundled NvChad configuration and first-run preparation flow.

### Phase 4: Packaging and polish

- Bundle the pinned Neovim build for each release target and include license
  notices.
- Verify bundled Neovim and NvChad assets in release packaging.
- Refine themes, statusline details, settings, keyboard-shortcut conflicts,
  onboarding hints, and failure messages.

## Acceptance criteria

- Entering Neovim Mode hides the standard workbench and shows the full-window
  Neovim layout. Exiting restores the previous workbench state.
- The Axon engine supports the documented Vim-style modes, motions, operators,
  commands, saving, and language features.
- A packaged build launches real Neovim with NvChad on each supported platform
  without the user installing Neovim.
- Neovim state remains separate from Axon state, and switching engines does not
  lose Axon work.
- Missing binaries, startup failures, and first-run plugin failures show clear
  messages and never leave the user trapped in a blank window.
- Existing Axon features and tests remain unaffected while Neovim Mode is
  inactive.

## Working decisions

- **Working name:** Neovim Mode. A distinct product name can replace it before
  release.
- **Default engine:** Axon engine. Real Neovim is one command or action away.
- **Neovim start location:** the active workspace root by default.
- **NvChad setup:** configuration is bundled; plugins and language servers may
  be fetched on first run with clear progress and errors.
- **Entry points:** command palette, configurable shortcut, and a visible
  control in the workbench.

[Back to Current Features](CURRENT_FEATURES.md) · [Back to the project README](../README.md)
