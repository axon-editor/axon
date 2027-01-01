<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Current Features

Axon currently includes:

## Workspace and workbench

- Real folder and multi-root workspace opening across multiple editor windows,
  with workspace trust and session restore
- Lazy file tree with Git colors, ignored-path handling, and independent watcher
  ownership in every Axon window
- Split panes with nested layout trees, drag-and-drop split zones, per-pane
  view state, draggable tabs, dirty indicators, close prompts, and shared
  Monaco models
- File-level navigation history, breadcrumbs, editor inspection, an inline Git
  history timeline, quick fixes, and peek definition
- Workspace search with jump-to-line and binary/cache exclusions
- Cmd+P project file search with file-first results and `>` command search
- Full-bleed Zen mode with a draggable, searchable workspace tree modal and
  keyboard command readout
- Settings UI and settings JSON, project/user settings separation, and
  per-workspace configuration
- Large-document and lockfile handling that reduces expensive language
  features for oversized files and known lockfiles
- Local History snapshots stored outside the repository, with a Local/Git
  timeline, colored diff previews, and explicit restore
- Toast notifications for updates, extension actions, and workbench events

## Editing and previews

- Live Markdown preview tabs connected to dirty editor content, with GFM,
  Mermaid diagrams, KaTeX math, footnotes, callouts, frontmatter, table of
  contents, heading links, theme-aware code fences, copy actions, PDF export,
  and editor/preview scroll synchronization
- Full-height HTML preview with browser logs routed into Output
- Image and video preview through Axon protocols
- In-editor PDF preview with continuous page rendering, text selection, search,
  zoom, rotation, password prompts, and byte-range local assets
- Code Snapshot editor tool with theme-aware syntax colors, configurable
  presentation, watermarking, clipboard copy, and PNG export
- Token inspector for debugging actual rendered syntax colors and semantic
  decoration output
- Rich syntax coloring through Monaco, TextMate/Shiki grammars, LSP semantic
  tokens, Axon decorations, and language-specific fallbacks

## Language intelligence

- Low-latency LSP completion, hover, diagnostics, navigation, rename, and
  formatting across bundled and install-on-demand language servers
- Language-server startup for TypeScript, Go, Python, Rust, C/C++, Java,
  Kotlin, Swift, Ruby, Dart, SQL, TOML, Zig, Terraform, LaTeX, Scala, Clojure,
  Haskell, Erlang, R, PowerShell, Assembly, Makefile, and other built-in
  language extensions
- Tailwind CSS warnings, hover details, and variant-aware utility completions
- Workspace-aware Language Tools for detected languages, server installation,
  lifecycle controls, status, install progress, and logs
- Format-on-save support with bundled Prettier fallback for common web and
  document languages when a language server does not format the file
- LSP diagnostic pull support with diagnostics routed into Problems

## Source control

- Source control view, side-by-side diffs, live Git line paint, branch and
  stash workflows, conflict helpers, and worktree management
- Git Graph editor tab with commit details, changed-file tree, comparisons,
  commit hover details, and per-node changed files
- Shared Git change classification across the sidebar, zen tree, Source
  Control, and editor paint
- Shared workspace snapshot for files, folders, Git, diagnostics, and open
  files used by the status bar, Axon Agent, and local model

## Terminal and agents

- Integrated terminal with tabs, isolated PTY ownership, bounded replay,
  200,000-line xterm scrollback, committed-byte acknowledgements,
  frame-coalesced scrollback repainting, command suggestions, and session
  health diagnostics
- Floating terminal window with live PTY handoff, replay on docking, and
  edge/corner resizing
- Built-in terminal workbench contribution loaded from the extension-oriented
  architecture
- Full-screen terminal agent TUI with model picking, thinking blocks,
  transcript Markdown, tool cards, approvals, questions, slash commands,
  session navigation, usage and compaction reporting, mouse selection/copy,
  and theme-aware styling
- Axon Agent sidebar with local tool-driven planning, file reads, diagnostics
  access, workbench action proposals, edit approval, persisted conversations,
  workspace links, and OpenCode-backed models
- Loopback MCP bridge exposing Axon shell, Planning, board, UI, and editor
  tools to managed OpenCode runs
- Interactive `axon` terminal sessions with workspace context, saved
  conversations, `axon resume`, slash commands, model selection, usage and
  compaction summaries, and streaming responses
- Managed OpenCode backend with isolated sessions, install/account detection,
  live model catalogs, v2 question forms, subagent lineage, and structured
  error handling

## Testing and debugging

- Test explorer with project-aware provider discovery, target runs, inline
  output, and auto-refresh, including Django `tests.py` and pytest layouts
- Native debugger with gutter breakpoints, a debugger modal, DAP session
  controls, watches, console output, and launch configurations
- Go Delve, Python debugpy, Node.js js-debug, and C/C++/Rust debugging with
  managed runtime downloads, bounded retries, timeouts, and SHA-256
  verification

## Planning and integrations

- Private Planning workspace with per-workspace SQLite storage, a sidebar, a
  persisted board tab, and a pan-and-zoom canvas with deterministic card slots
- Whiteboard layer with drawing tools, selection and resize handles, inline
  text and sticky editing, image import, capped undo/redo, context menus, and
  delete confirmation
- Planning drawer with full-height Write and Preview modes and debounced
  auto-save
- Agent tools for Planning cards and board items with partial patches,
  translation offsets, image metadata, approvals, and cross-surface sync
- Spotify integration with connect/auth, sidebar and floating player, playback
  controls, devices, liked songs, and a status bar playing indicator

## Extensibility and appearance

- Declarative user/workspace extension discovery plus trusted built-in runtime
  activation, command execution, contribution registries, diagnostics, and
  workbench feature routing
- Host-owned extension APIs for previews, tabs, terminals, agents, workspace,
  Git, settings, tasks, testing, debugging, languages, webviews, storage,
  output, and toasts
- Built-in extension packages for agent, Code Snapshot, debugger, Git, HTML
  preview, icons, Markdown, media/PDF previews, Planning, Problems, Search,
  Settings, Spotify, Tasks, Terminal, Testing, themes, language tools, and
  built-in languages
- Dedicated Extensions storefront window with gallery, category chips,
  featured cards, full-page details, install spinners, and cached registry
  fallback
- Dedicated About window with shared surface theme and glass sync, and
  dedicated Settings and Terminal windows
- Extension-backed built-in themes, selectable Axon-native icon themes, custom
  themes, imported VS Code and Zed theme/icon normalization, and imported fonts
- Solid Look and native Glass Look window styles with theme-aware vibrancy and
  shared surfaces across windows
- Splash screen and custom app icon/name

## Planned

- [Neovim Mode](NEOVIM_MODE.md): a full-window, NvChad-inspired editing mode
  with an Axon-backed engine and a bundled real Neovim engine in packaged
  builds

[Back to the project README](../README.md)
