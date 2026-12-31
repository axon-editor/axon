<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Changelog

## Next

## v4.6.0

- Added Codex-style drag selection with automatic clipboard copy, clickable tool
  cards, thoughts, code blocks, slash commands, pickers, and modal actions to
  the terminal agent, and removed `/select` and Ctrl+Y selection mode.
- Made the terminal agent theme aware with dark and light palettes, including
  markdown, surfaces, the logo, and `AXON_TUI_THEME` override support.
- Repaired agent TUI modal sizing, composer history, status restoration after
  copy, empty usage panels, responsive hints, and narrow-terminal layout.
- Hardened agent CLI streaming, stale event handling, approval and question
  state, OpenCode lifecycle cleanup, and Unicode question input.
- Removed the floating rounded workbench cards and restored an edge-to-edge
  layout, thin resize lines with wider hit areas, and glass visibility across
  windows and light themes.
- Kept completion names visible beside long signatures and updated
  `golang.org/x/text` to `0.39.0` to resolve the high-severity advisory.
- Updated `js-yaml`, `minimatch`, `glob`, and `tar` to patched releases and
  cleared all open npm advisories.
- See the [v4.6.0 Release Notes](docs/releases/v4.6.0.md) for the included
  commits.

## v4.5.0

- Added host-owned extension APIs for workspace, Git, settings, tasks, testing,
  debugging, languages, webviews, storage, and output through separate contract
  packages, main and renderer hosts, preload bridges, runtime capabilities,
  tests, docs, and examples.
- Fixed icon theme assets expiring during the renderer session by keeping asset
  tickets alive until the window closes.
- Fixed Spotify playback auto-advance, floating player positioning, and added a
  status bar playing indicator that toggles the Spotify sidebar.
- Ad-hoc signed macOS app bundles with stable bundle identity and moved arm64
  release builds to the macOS 26 runner.
- Replaced JSX conditional null ternaries with logical rendering across editor
  and built-in extension components.
- See the [v4.5.0 Release Notes](docs/releases/v4.5.0.md) for the included
  commits.

## v4.4.0

- Added host-owned extension APIs for previews, tabs, terminals, and agents
  with separate contract packages, main-process hosts, validated renderer
  routing, preload bridges, and runtime API examples.
- Added selectable Axon-native icon themes with an Appearance picker and icon
  previews, richer built-in Catppuccin, Minimal, and Ghosty icon packs, VS Code
  and Zed import normalization, and storefront card previews.
- Moved Extensions into a dedicated storefront window with a gallery, category
  chips, featured card, full-page details, install spinners, and cached
  registry installs when refresh fails.
- Moved About Axon into a dedicated window with shared surface theme and glass
  sync, renderer menu and command-palette routing, and update-notes handoff.
- Added in-editor PDF preview with continuous page rendering, text selection,
  search, zoom, rotation, password prompts, local asset byte-range responses,
  native file-open routes, and agent and CLI `open_pdf` tools.
- Added a Planning board tab with fullscreen and drawer surfaces, a pan-and-zoom
  canvas with persisted card positions, whiteboard items, debounced auto-save,
  undo and redo, context menus, delete confirmation, and live cross-surface sync.
- Shared Planning and open-file tools with the CLI agent, and exposed Axon shell,
  Planning, and board tools to OpenCode through local MCP bridges in the desktop
  and CLI.
- Added OpenCode usage and compaction reporting, v2 question forms, structured
  errors, child approval routing, live model catalog refresh, background
  subagent wakeups, and untimed event streams.
- Expanded the CLI with `/usage`, ash overlay panels, an AXON empty state, live
  model picker filtering, hidden raw tool cards, and quit farewell summaries.
- Added seamless nested split editor layouts with drag drop zones, pane commands,
  persisted split weights, per-pane Monaco view state, and independent status
  bar settings.
- Added LSP diagnostic pull support, shared Git change classification across
  editor surfaces, indentation guide alignment with opt-in Prettier indentation,
  and untitled quick new files without forced TypeScript extensions.
- Bundled preload scripts into single CJS files, removed temporary `.axon-*`
  files from Git status, updated npm and Go dependencies and GitHub Actions, and
  remediated npm security advisories.
- See the [v4.4.0 Release Notes](docs/releases/v4.4.0.md) for the included
  commits.

## v4.3.3

- Added file-level editor navigation history with back and forward shortcuts,
  command-palette actions, visible toolbar controls, and restored cursor
  locations, and enriched the editor with breadcrumbs, inspection, an inline
  Git history timeline, quick fixes, and peek definition.
- Widened the editor code gutter so line numbers and folding controls stay
  visible, and ranked open editors first for empty file searches.
- Added native debugging with gutter breakpoints, a debugger modal, DAP session
  controls, Go Delve, Python debugpy, Node.js js-debug, and C/C++ and Rust
  launch configurations.
- Added managed debugger runtimes and verified downloads with bounded retries,
  request timeouts, redirect and size limits, and SHA-256 checksums.
- Added animated workspace file and folder totals beside the Git graph with a
  settings toggle, compact counts, direction-aware digit rolls, and debounced
  refresh.
- Unified files, folders, Git, diagnostics, and open files into a shared
  workspace snapshot used by the status bar, Axon Agent, and the local model.
- Added the private Planning workspace with per-workspace SQLite storage, a
  configurable sidebar, a Markdown planning board, and agent tools for list,
  read, search, create, update, and delete.
- Surfaced OpenCode question events in the agent timeline and CLI with inline
  prompts, multi-select and custom answers, prompt history, and preserved
  approvals for commands, edits, and web fetches.
- Added private Local History snapshots outside the repository, with Local and
  Git timeline tabs, colored side-by-side previews, and explicit restore
  controls.
- Kept generated-directory filtering relative to the indexed workspace root so
  temp-directory names cannot hide workspace contents.
- Removed duplicate Chromium blur from native glass overlays so vibrancy
  repaints cleanly without persistent compositor promotion.
- Fixed the main-process build by restoring the workspace capability handler
  import, and kept the Local History bridge inside the sandbox-safe preload
  bundle.
- See the [v4.3.3 Release Notes](docs/releases/v4.3.3.md) for the included
  commits.

## v4.3.2

- Kept Git status from disappearing after startup when a failed probe follows a
  successful one, and preserved it when the same workspace is applied twice.
- Kept the last known changes and branch when a Git status scan degrades, and
  expired the cached repository root so nested repositories are rediscovered.
- Re-authorized approved workspace roots for Git after a window restore, and
  granted read access only to the exact changed files.
- Added editor surface settings for a flat code area: code top spacing, active
  line highlight, bracket pair rails, and occurrence outlines. The three
  decoration toggles are off by default.
- Stopped settings saves from creating or writing `axon.json`. A project file
  is read when it exists, but saves only touch the user settings file.
- Removed the dead `theme_overrides` setting and kept theme and glass ownership
  with the user profile.
- Fixed OpenCode model discovery in the terminal and sidebar by waiting for the
  catalog to populate and giving OpenCode its own startup budget.
- Restored OpenCode Go account models without sharing Axon conversations with
  the OpenCode TUI by passing the stored API key to the managed server.
- Isolated development state under `AXON_STATE_DIR` and `~/.axon-dev`, made a
  missing packaged core visible with a native dialog, and added a release check
  that packaged extensions match the source tree.
- Moved CI and release builds to Node 24, matching Electron 42.
- Stopped the workspace watcher from exhausting file descriptors on generated
  trees such as `ios/Pods`, which caused `spawn EBADF` failures in Git.
- Kept Markdown task checkboxes and their labels on the same line instead of
  pushing the text below the checkbox.
- See the [v4.3.2 Release Notes](docs/releases/v4.3.2.md) for the included
  commits.

## v4.3.1

- Made Git discovery work in packaged builds by resolving Git through the
  recovered login-shell environment instead of Finder's minimal environment.
- Kept Git discovery off the workspace loading path so a slow Git process can
  no longer hold the app for minutes before the editor is usable.
- Hid terminal command suggestions while the cursor is in the middle of a typed
  command, so left-arrow editing no longer brings back ghost text.
- See the [v4.3.1 Release Notes](docs/releases/v4.3.1.md) for the included
  commits.

## v4.3.0

- Fixed syntax coloring so language-tagged captures resolve to their real
  capture, exact theme keys beat inherited parents, and parameters, methods,
  classes, HTML attributes, CSS selectors, and constructors keep their own
  colors.
- Added dotenv as a real language with property keys, string values, numeric
  and boolean scalars, comments, and interpolation, instead of parsing `.env`
  files as shell scripts.
- Guarded member-access promotion so string, number, comment, and punctuation
  tokens can no longer become properties or method calls.
- Registered hover, navigation, and completion providers for every installed
  language server, including Swift, Ruby, Dart, SQL, TOML, Zig, Terraform,
  LaTeX, Scala, Clojure, Haskell, Erlang, R, PowerShell, Assembly, and
  Makefile.
- Fixed Python startup and environment discovery so the bundled Pyright server
  initializes, hover and completions respond, and the selected virtual
  environment reaches Pyright.
- Taught the Test Explorer to discover Django `tests.py` files, respect pytest
  configuration, use project virtual environments, and auto-refresh when test
  files or project markers change.
- Reorganized semantic-token, language-registration, LSP-definition,
  shared-language, and Git-status modules into capability folders.
- Added a dev preflight that reclaims orphaned core, PTY, and Vite listeners
  while refusing to kill a live session.
- Lifted the sidebar context menu and workspace trust dialog above the
  workbench regions so their buttons are clickable and their panels are no
  longer painted under the editor.
- Made Git status resilient across windows by disabling optional Git locks for
  read-only commands, retrying transient failures, preserving repository
  identity, keeping the previous status on refresh errors, and reporting
  failures to the Git output channel.
- Authorized every restored workspace root per renderer so Git, tests, and
  terminals discover roots restored into a second window.
- Added a full-screen terminal agent TUI with a capability-split app, model
  picking, thinking blocks, thought navigation, transcript markdown, tool
  cards, approvals, shared SQLite conversation history, fuzzy slash commands,
  copy selection, mouse scrolling, and session navigation.
- Added managed OpenCode as an agent backend with isolated sessions, account
  and install detection, persisted model turns, and exact model arguments and
  command aliases.
- Hardened workspace path handling, cleared CodeQL findings, updated vulnerable
  dependencies, and sanitized Markdown HTML.
- Fixed Markdown preview rendering for raw HTML images and release-note
  formatting, and scoped the dedicated Settings window to the active workspace.
- See the [v4.3.0 Release Notes](docs/releases/v4.3.0.md) for every included
  commit.

## v4.2.0

- Added a full-bleed Zen canvas and a draggable, searchable workspace tree
  modal, with an Appearance setting for opening the tree as a modal or the full
  sidebar.
- Rebuilt the glass workbench surfaces: floating rounded cards, a glass
  terminal, runtime macOS vibrancy refresh, solid settings and folder-picker
  popups, and fixed Spotify branding.
- Preserved terminal workspace setup across a floating handoff and hid the
  editor chrome behind a zoomed glass terminal.
- Expanded the agent tools with glob, grep, paged reads, breadth-first
  `list_files`, `write_file`, `create_directory`, and `run_command` with ask,
  allowlist, and auto command policies.
- Moved agent file writes to atomic main-process writes and added contained
  command execution with a controlled environment, timeout, output cap, and
  process-tree termination.
- Persisted the full agent timeline, thoughts, tool cards, and edit proposals
  as readable JSON under `~/.axon/sessions`, with a one-time migration from
  localStorage.
- Streamed agent thinking while planning, kept tool results in context,
  forwarded tool schemas on streaming turns, and cut latency by reusing the
  planning response.
- Rebuilt the agent model pickers on one shared surface with installed and
  needs-download groups, memory-fit notes, workspace link opening, and
  user-controlled chat scrolling.
- Polished the Zen tree, contextual workbench icons, status bar text, workspace
  root header, Git compare modal, and file-tree status cues.
- Rewrote the README with current Solid Look and Glass Look screenshots,
  badges, download guidance, and development documentation.
- See the [v4.2.0 Release Notes](docs/releases/v4.2.0.md) for every included
  commit.

## v4.1.0

- Turned Axon Agent into a tool-driven assistant: it plans workbench actions
  with model tool calls, proposes edits and UI actions as cards that run only
  on approval, and reads problems, searches files, and closes tabs through a
  shared editor-tool layer.
- Added an autonomous agent mode next to the read-only CLI action, and showed
  every tool argument and result in an expandable card while it works.
- Cut agent latency by keeping the local model warm between turns, trimming
  the autonomous context to paths, on-screen state, and diagnostics, and
  raising the model context window so tool schemas survive longer runs.
- Detected host memory and OS once in axon-core and used it to rank nine
  models, so the sidebar and settings show what this machine can run and flag
  models that need more memory.
- Polished the Ask Axon sidebar with the real Axon mark, animated popovers
  behind a shared dismiss hook, a stable installed-model dropdown, and
  conversation handling that stops duplicating blank threads.
- Degraded editor features on large and lockfile documents: a three-tier
  document policy skips semantic tokens, Shiki decorations, completions, and
  language-server warmups on heavy files so they open fast.
- Made every modal panel viewport-scaled and drag-resizable, with sizes that
  clamp to the window, persist per panel, and reset on double-click or Escape,
  and removed the heavy drop shadows that sat behind modal panels.
- Fixed ghost-frame stacking behind native glass popups by tinting the window
  root at the glass alpha instead of leaving it fully transparent.
- Reclaimed the macOS traffic-light inset in the dedicated terminal window
  while it is fullscreen and restored it on exit.
- Repaired the agent action CI break with the missing main-process action entry
  and split prompt building out of ai.go to hold the line-count ceiling.

## v4.0.0

- Added a zen aesthetic mode that hides the toolbar, sidebar, status bar, and
  footer, keeps commands reachable through Cmd+Shift chords, and restores the
  previous layout when zen is exited.
- Moved the terminal panel into a dedicated OS window that survives the move:
  PTYs are handed off with a delta replay, the window force-docks if its
  renderer stalls, and the docked panel collapses to a slim bar while floating.
- Gave the floating terminal full edge and corner resize, extracted the resize
  math into tested helpers, and split the terminal module into components and
  hooks.
- Kept macOS command shortcuts working while the terminal has focus, and stopped
  a Tab-accepted suggestion from stranding focus on the toolbar.
- Fixed ghost-frame stacking behind native glass popups by containing the
  composited layers, repainting the surface on hover, and keeping chrome
  surfaces barely tinted so the compositor always has a backdrop.
- Reverted the glass compositor hints that could not affect a clear renderer
  surface, and passed the resolved appearance through to the glass fallback so
  a light theme stops falling back to a dark neutral.
- Unified the git line paint between the editor and the diff, so the modified
  side reads as Axon gold instead of a native green insertion, deleted lines
  stop marking the wrong line, and changed files render for every node in the
  git graph.
- Showed the native glass material through the git side-by-side diff and fixed
  its empty-range marker and per-side token collections.
- Recognized `.mdx` files as Markdown, and stopped method body tokens from
  inheriting the function color by requiring the method definition scope with
  the function name.
- Stopped the test explorer refresh from spinning forever by reading the output
  callback through a ref and keying listeners on the workspace.
- Removed the blank strip above zen tabs and stopped workbench chrome and the
  tab strip drag band from trapping toolbar menus and swallowing clicks.
- Resolved settings and editor window preload paths after the window sources
  moved, and repointed CI test paths at the reorganized files.
- Reorganized the editor, extension, and CLI sources into domain subpackages
  without changing behavior.
- Added root scripts for the checks CI runs, and documented the macOS
  first-launch block on unsigned builds.

## v1.3.9

- Installed extensions from the hosted axon-editor registry, opened extension
  webviews in editor tabs, and added marketplace detail views, uninstall, and
  bundled README rendering through local-asset tickets.
- Replaced react-markdown with an owned Markdown pipeline built on a line-by-line
  plugin parser, a Shiki HTML renderer, and in-place DOM patching with
  bidirectional scroll synchronization.
- Fixed the out-of-memory crash caused by a code-fence pattern matching
  headings, and sanitized raw HTML before it reached the Markdown preview.
- Kept the Markdown preview live while typing, resolved local media to axon
  ticket URLs, parsed inline formatting, and eliminated redundant repaints.
- Framed Markdown videos as centered cards on a stable 16:9 stage with opt-out
  classes, and started a bare video on click.
- Rebuilt the AI chat sidebar with context chips, a `/` command menu,
  conversation search, pinning, and a per-message context menu.
- Added native inline AI completions with details rendered in the suggest
  widget, and restricted the DevTools inspector to development builds.
- Opened settings in a dedicated window with live preview and convergent saves,
  added a row-level search popup, and made the JSON tab edit the global
  settings file.
- Kept nested sidebar folder expansions alive across collapses and restores.
- Showed commit author avatars across Git history surfaces, full commit bodies
  in the line-trace popover, and deduplicated blame results.
- Painted rich semantic tokens on Git diff surfaces, improved file-status
  badges, and gated every Git operation on repository detection.
- Registered Axon as a macOS folder handler and added an Open in Axon Finder
  menu item for folders and directories.
- Tracked file watchers per path with reference-counted cache trust, watched
  every mounted buffer, and stopped re-reading files deleted on disk.
- Removed blocking synchronous file reads from main-process hot paths,
  fingerprinted cache hits with a single stat call, and registered Monaco
  languages once per session.
- Warmed the Shiki highlighter at startup and made LSP overlay waits adapt to
  session warmth instead of always paying the cold cost.
- Stopped renderer layout rebuilds on editor clicks, fixed memory leaks that
  grew during long sessions, and reworked cache tests around the promise API.
- Suggested past commands inline in the terminal from real xterm prompt-row
  geometry and the terminal host's actual shell.
- Kept a zoomed terminal panel clickable, restorable with Escape, and resettable
  when hidden, and added drag-to-reorder for terminal tabs without rebuilding
  PTYs.
- Fixed a close-timer race that could strand a full-window modal over the
  workbench, and kept zoomed panel tooltips off their own buttons.
- Established guarded repository pipelines across Go, editor, filesystem,
  terminal, and build validation with an aggregate required check.
- Added MIT copyright headers to all source files, documented the managed
  language-server build step, and pinned all Tailwind oxide platform binaries.
- Patched vulnerable npm dependencies, made the CLI install prompt theme-aware,
  and suppressed the Shiki dynamic-import warning.

## v1.3.8

- Preserved rich TextMate and language-server token identity through final theme
  resolution, including authored theme inheritance and complete font styling.
- Made TextMate enrichment fail safely under CPU contention so Monaco and LSP
  coloring remain available without stalling the renderer.
- Repaired managed language-tool installations with compatible Makefile server
  dependencies, staged import validation, download timeouts, and clean retries.
- Applied Fira Code, JetBrains Mono, and custom editor font selections correctly,
  with bundled preset faces and consistent picker previews.
- Kept known binary formats such as XLSX out of Monaco and Git text diffs while
  preserving normal Source Control staging and commit operations.
- Updated running terminal applications and xterm palettes when the active theme
  changes without recreating PTYs or losing scrollback.
- Hardened packaged PTY ownership, shutdown, socket recovery, secret isolation,
  and bounded diagnostics so stale terminal hosts cannot survive Axon.
- Reclaimed macOS titlebar space in native fullscreen and rebalanced the Dock
  icon against neighboring application icons.
- Made breadcrumbs the editor viewport boundary and added a configurable Top or
  Bottom hover-placement preference with Top retained as the default.
- Separated open folders from recent history and restored single-root Open Folder
  replacement while preserving explicitly restored multi-root sessions.
- Strengthened release publishing with signed Windows updates, architecture-aware
  macOS metadata, tag/version verification, and one aggregated draft release.
- Enforced renderer-scoped workspace capabilities and opaque local-asset tickets
  across privileged Git, LSP, preview, task, test, extension, and file operations.
- Isolated background work, events, processes, preview servers, and saved layouts
  by window while keeping renderer processing alive when Axon is backgrounded.
- Completed workbench effect dependencies and replaced loose application-view
  boundaries with concrete shared types checked during compilation.
- Patched every high-severity application dependency finding and updated Monaco
  language registration for the current production API layout.
- Kept JavaScript language servers inside ASAR, reducing unpacked resources to 21
  native files while verifying TypeScript execution from the packaged archive.

## v1.3.7

- Restored managed SQL language-server downloads after SQLS moved to its
  canonical GitHub organization.
- Fixed semantic token colors reverting to the previously applied theme after
  typing in an editor that remained mounted across a theme change.
- Kept terminal output stable during long-running streams by delegating ordered
  writes, scrolling, and redraw scheduling to xterm instead of Axon's former
  manual rendering pipeline.
- Corrected xterm scroll-region handling so full-viewport CSI scroll operations
  retain displaced rows in scrollback rather than overwriting terminal history.
- Prevented Vite's development prebundle from serving an unpatched xterm copy,
  keeping development and packaged terminal behavior aligned.
- Preserved terminal application shortcuts such as Codex transcript access by
  restoring xterm focus and exempting terminal input from editor-level capture
  handlers.
- Released xterm's document-level selection state after opening terminal links,
  preventing pointer movement from selecting text when returning from a browser.
- Stabilized Markdown and MDX previews across clicks, Git refreshes, and layout
  updates so media, Mermaid diagrams, and rendered content remain mounted.
- Recovered the packaged PTY host before issuing new terminal tickets, with
  bounded reconnect backoff after genuine service failures.
- Prevented stale Chromium frames from appearing through native Glass after a
  workspace switch by remounting workspace state and pulsing the compositor.
- Standardized Git paints on semantic green, gold, red, and cyan palettes across
  explorer decorations, gutters, minimaps, rulers, and diff backgrounds.
- Added real Electron terminal pixel coverage for sustained output and complete
  scrollback traversal, including WebGL2 execution under Linux CI.
- Refreshed the Axon product gallery with current workspace, editor, Git,
  language-intelligence, diagnostics, and project-output workflows.

## v1.3.6

- Removed active-theme tinting from native Glass editor, sidebar, panel,
  terminal, and window chrome surfaces while retaining readable overlays.
- Added Blank Ghibli, Sequoia, Snowfall, Uniform Midnight, and Vitesse Refined
  theme packs, and refreshed Axon Parchment with the Gruvbox Light Soft palette.
- Improved Zed-theme imports with inherited surface colors, shorthand hex
  expansion, and Monaco mappings for line, selection, guide, and scrollbar UI.
- Made Axon Black the resilient default when a persisted or extension-provided
  theme is unavailable, including an emergency runtime fallback.
- Applied Settings changes automatically with debounced persistence, close-time
  flushing, stale-save protection, and an explicit reset path.
- Synchronized active and recent workspace folders across every open window so
  the same folder does not appear in conflicting picker sections.
- Preserved independent terminal sessions across multiple Axon windows by
  separating slow health probes from actual PTY host process exits.
- Kept the packaged Axon icon stable in the macOS Dock instead of replacing it
  with development or renderer artwork after launch.
- Added a compact themed Monaco hover, centered breadcrumb navigation, and a
  typed memoized editor-options builder.
- Opened Git commit comparisons as editor tabs, cached graph and history data,
  and added Git Graph beside Source Control in the status bar.
- Made Git graphs, diffs, gutters, badges, dialogs, and worktree actions follow
  the active theme instead of relying on fixed light or dark colors.
- Moved the complete feature inventory out of the README into dedicated project
  documentation while preserving readable links from the repository overview.
- Restored strict renderer CI after the workbench Git contribution became an
  unused local binding while remaining available to overlays through props.

## v1.3.5

- Completed terminal scrollback rendering so displaced and trailing output
  remains visible without moving a reader who has scrolled away from the tail.
- Added resilient WebGL terminal rendering with automatic DOM fallback and
  persisted acceleration controls.
- Preserved shell and agent input shortcuts by reserving terminal clearing for
  unmodified `Cmd+K` and allowing `Ctrl+K` to reach terminal programs.
- Added one-second trailing Auto Save across visible and detached buffers, with
  synchronized controls in File, Command Palette, and Settings.
- Made bundled Prettier the primary formatter for supported web, configuration,
  and Markdown files while retaining language-server formatting as fallback.
- Reworked AI model settings around the searchable model catalog with download
  state, descriptions, refresh feedback, and retained custom selections.
- Added native application glass with platform materials, persisted startup
  state, theme-aware surface contrast, and opaque interaction popups.
- Kept editor font presets scoped to code so they no longer override the
  interface font selected under Appearance.
- Stabilized Axon Line Trace commit popovers across pointer movement, scrolling,
  editor widget replacement, window blur, and document visibility changes.
- Redesigned Open Folder with responsive workspace and recent-folder sections,
  filtering, explicit browsing, and a persistent repository clone workflow.
- Restored YAML language-server startup when npm places AJV 6 at the workspace
  root by resolving the draft-04 adapter against YAML's compatible AJV 8.

## v1.3.4

- Isolated terminal ownership in a dedicated PTY host so Core recovery no
  longer terminates active shells or destroys their scrollback.
- Moved packaged PTY control onto owner-only Unix sockets and Windows named
  pipes while keeping authenticated terminal streams on private loopback IPC.
- Preserved visible terminal history during sustained output with acknowledged
  delivery, coalesced viewport repainting, and measurable commit latency.
- Added cancellable ripgrep-backed workspace search with project-aware ignores,
  virtual-environment detection, validated results, and a Go fallback.
- Kept very large files responsive with bounded language work, lightweight
  tokenization, linear semantic merging, and reduced document-wide indexing.
- Added the Axon Buffer Engine with shared text caching, concurrent-read
  deduplication, retained Monaco models, and explorer-driven prefetching.
- Made explorer and Git state react promptly to deep external file changes while
  avoiding redundant folder scans and stale trailing status refreshes.
- Stabilized managed language-tool extraction, cancellation, activation, retry,
  document synchronization, and JVM cold-start behavior.
- Added project-aware Python environment discovery and automatic selection for
  nested workspaces, monorepos, custom environment names, and ancestor folders.
- Completed Markdown and MDX preview support with Mermaid, highlighted code,
  math, frontmatter, callouts, citations, wiki links, task editing, synchronized
  scrolling, printing, PDF export, and strict content sanitization.
- Restored `axon .`, startup file routing, workspace-less secondary terminals,
  and language intelligence after managed tools finish installing.
- Reorganized editor modules, softened dark-theme borders, and made the native
  boot shell follow the saved Axon theme without enabling costly transparency.
- Refreshed extension documentation and added loadable language metadata,
  runtime API, and theme examples.

## v1.3.3

- Stabilized terminal scrollback during sustained agent output so live writes no
  longer displace, compress, or hide previously rendered lines.
- Improved terminal and editor responsiveness when Axon runs multiple windows,
  while retaining themed terminal contrast and colored explorer icons.
- Added Axon Line Trace with faint inline Git attribution, author avatars,
  profile links, and a delayed theme-aware commit popover.
- Added Axon Black and Axon White as complete built-in themes and removed the
  duplicate Minted theme entry.
- Expanded Spotify with Liked Songs, remembered playback devices, a wider
  theme-aware player, and an animated now-playing waveform.
- Identified native app windows as `Axon - {folder}` and introduced a polished
  production desktop icon.
- Enabled folder moves in the explorer and changed editor-pane file drops to
  open files directly instead of importing copies into the workspace.
- Allowed exact LSP-returned dependency and standard-library sources to open
  read-only without granting broad access to their parent directories.
- Enabled hover, completion, navigation, and semantic tokens for authorized
  external files when an active workspace language server is available.
- Shortened syntax-color first paint by prioritizing TextMate tokens, merging
  late LSP overlays in place, and reducing semantic and Go repaint delays.
- Reduced fixed explorer watcher latency from roughly 180 ms to roughly 40 ms.

## v1.3.2

- Added Axon Parchment as a built-in light theme with complete editor, syntax,
  Monaco widget, terminal, and ANSI colors.
- Made LSP hover, autocomplete, and status-bar controls follow active theme
  tokens instead of fixed dark-theme colors.
- Added editor settings for automatic suggestions, trigger-character
  suggestions, completion preview text, and word-based suggestions.
- Revealed and activated files in the explorer after workspace search, quick
  open, and language navigation, including files inside lazy nested folders.
- Reworked the status accent into a thin left-to-right flowing streak with
  reduced-motion support.
- Preserved Git line paint when added, modified, or deleted content is removed,
  restored, or replaced repeatedly in an open editor.
- Stabilized live Markdown preview rendering during rapid edits and prevented
  stale asynchronous renders from replacing newer content.
- Made language-tool installation recover after file switches, renderer
  remounts, completed downloads, cancellation, and interrupted activation.
- Corrected React test-environment typing so CI resolves renderer tests without
  false TypeScript failures.

## v1.3.1

- Added a built-in code snapshot editor with selection capture, syntax-aware
  PNG rendering, configurable framing, Axon branding, clipboard copy, and
  native save support.
- Added live editor controls for tab size, spaces, indentation detection,
  source padding, indentation guides, active guides, and bracket-pair guides.
- Reworked TypeScript project discovery for arbitrary monorepos without
  hardcoded Axon source paths.
- Fixed terminal live-tail output loss while an agent streams into the visible
  viewport and preserved detached readers while new output continues.
- Detected Git initialization inside an already-open workspace without requiring
  the folder to be closed and reopened.
- Kept open files, Git state, and the workspace tree current across rapid agent
  writes, atomic file replacement, and multi-file watcher bursts.
- Added built-in syntax detection and lazy grammars for Swift, Ruby, Dart, SQL,
  TOML, Zig, Terraform, LaTeX, Scala, Clojure, Haskell, Erlang, R, PowerShell,
  Assembly, Makefile, XML, and Protocol Buffers.
- Added secure on-demand language-tool installation with pinned versions,
  integrity verification, archive traversal protection, cancellation cleanup,
  atomic activation, repair, update, and dependency-aware uninstall support.
- Added private managed Java, .NET, and PowerShell runtimes where required while
  sharing dependencies between compatible language servers.
- Kept npm-backed language servers and Go bundled while excluding roughly
  485 MB of other uncompressed native server resources from release packaging.
- Moved workspace language controls to the left status bar and added a focused
  Language Tools surface with detection, install progress, lifecycle actions,
  and logs.
- Fixed YAML startup with npm-hoisted development dependencies, stopped
  Makefiles from activating C++, and treated `.dockerignore` as an ignore file.
- Corrected editor zoom direction and viewport preservation, kept zoomed text
  line height proportional, and restored `Cmd/Ctrl+B` sidebar toggling.

## v1.3.0

- Moved the Git commit graph from Source Control into a normal editor tab with
  searchable history, graph lanes, refs, and commit metadata columns.
- Added delayed animated commit previews and an on-selection details pane that
  remains hidden until requested and scrolls independently.
- Displayed changed files using their real collapsible repository folder tree
  and opened leaf files in Axon's existing historical comparison view.
- Split Git graph rows, previews, details, file trees, lanes, and reference chips
  into focused components instead of concentrating the feature in one module.
- Added resilient author initials when a remote Gravatar is absent or fails to
  load; the existing HTTPS image CSP remains unchanged.
- Isolated every packaged Axon launch on a private random Core port so stale
  orphan processes cannot intercept folder-opening requests from a new app.

## v1.2.10

- Removed the TypeScript completion-list bottleneck by resolving documentation
  and auto-import edits lazily for only the focused suggestion.
- Shortened completion and hover failure ceilings and reduced Monaco hover delay
  so language feedback appears promptly without long loading states.
- Reworked the autocomplete popup into a narrower, denser surface with tighter
  rows, restrained rounding, and no persistent status strip.
- Fixed terminal output following during overlapping xterm writes by preserving
  each batch's pre-write viewport state.
- Kept terminal output draining and painting while Axon is behind another app by
  disabling Chromium background throttling on normal and reused boot windows.
- Replaced synchronous workspace traversal and metadata stats with bounded async
  filesystem batches so large projects no longer block Electron's main thread.
- Reduced semantic-token refresh latency from 650 ms to 175 ms.
- Gave every Axon window independent file and Git watchers, direct event routing,
  and workspace-scoped language-server cleanup.
- Added project opening from local folders or cloned repositories with live clone
  progress and post-clone workspace activation.
- Made HTML preview use the full editor height and routed browser console output
  into Axon's Output tab.
- Updated Electron to 42.4.0 for current Chromium/V8 fixes and improved native
  browser-process stability on Intel macOS.

## v1.2.9

- Secured axon-core with loopback-only binding, per-launch authentication,
  ownership proofs, restricted origins, and validated workspace boundaries.
- Replaced renderer access to the Core bearer token with an allow-listed
  main-process request proxy and one-time terminal connection tickets.
- Fixed terminal tail loss and high-volume output integrity with acknowledged
  replay cursors, final-frame draining, and regression coverage.
- Added persistent, symlink-aware workspace capabilities for file, settings,
  terminal, and Core operations.
- Accelerated file loading by removing duplicate renderer-to-Core
  serialization and performing capability-checked text I/O in the main process.
- Reduced editor startup work by mounting tabs lazily, limiting watchers and
  language servers to active files, and deferring non-critical activation.
- Reduced typing work by coalescing React snapshots, LSP synchronization,
  semantic decoration refreshes, and whole-file syntax scans.
- Split Shiki grammars into per-language lazy chunks and corrected JSON object
  keys so they use property styling instead of string-value styling.
- Added accurate draggable split-pane dividers with larger hit targets, pointer
  capture, frame-batched updates, and minimum pane sizing.
- Added Save As, Open Recent, and one-pass workspace replacement with bounded
  traversal and atomic file writes.
- Fixed TypeScript project ownership for `vitest.config.ts`, eliminating false
  missing-Node-type diagnostics in the editor.
- Bundled distinct Inter and IBM Plex Sans UI faces and migrated legacy font
  names that previously collapsed to the same system fallback.
- Deduplicated theme IDs across extension sources so Settings, startup, Welcome,
  and Monaco share one highest-precedence theme contribution.
- Added the root MIT License for GordenArcher and Axon Editor Group and aligned
  the workspace package metadata with the public license.
- Synchronized the packaged language-server dependency allow-list with the
  current lockfile closure so all release platforms pass bundle verification.
- Added the dependency-closure packaging check to normal CI so a lockfile change
  cannot wait until a release tag to expose missing language-server files.

## v1.2.8

- Added a packaged-build Git decoration heartbeat so modified files continue to
  repaint in the sidebar even when native filesystem `change` events are missed
  by the installed Electron app.
- Stabilized terminal link handling by routing confirmed OSC/link clicks through
  Axon's opener path and removing the xterm canvas renderer path that crashed
  during workspace switches.
- Fixed workspace handoff from `axon .` so terminal-launched folders do not
  reopen a previously closed workspace before settling on the requested path.
- Added empty-pane drag-and-drop import for external files and media, keeping
  dropped content on the same validation/import path used by the rest of Axon.
- Added debugger and workspace-index extension contracts so the next extension
  host slices have typed contribution points instead of ad hoc workbench hooks.
- Pipelined terminal renderer output so xterm writes are scheduled more
  predictably without blocking the whole stream on every chunk.
- Added richer syntax maps across the remaining built-in themes, including
  Anysphere, Apathy, Arctikai, Axon, Catppuccin, Solarized, and Zed.
- Reduced stale main-process workspace work and coordinated workspace service
  hydration so switching projects does less outdated indexing, watching, and
  service startup work.
- Fixed dev asset loading and workspace hydration regressions that made local
  workspace switches feel slower or less deterministic.
- Stabilized YAML token coloring and added CI checks for the main Electron
  process so push-time validation catches missing generated config and
  TypeScript errors earlier.
- Added GitHub Actions validation on every push.
- Corrected packaged workspace handoff refresh behavior so packaged launches
  and CLI opens keep the requested folder as the source of truth.

## v1.2.7

- Finished the next extension-host slice with built-in activation, command
  runtime wiring, contribution registration, extension lifecycle state, and
  diagnostics for slow or failed activation paths.
- Moved more first-party IDE surfaces behind built-in extension ownership,
  including agent, terminal, Git/source control, search, settings, testing,
  problems, language tools, tasks, Spotify, Markdown preview, HTML preview, and
  media preview contribution boundaries.
- Added `extensions/builtin/README.md` to document how built-ins, language
  manifests, workbench code, and shared platform boundaries should be owned.
- Continued the production architecture migration by splitting app, workbench,
  platform, service, extension, and package responsibilities across the new
  folder structure.
- Rebuilt terminal session IO around a platform service boundary with
  renderer-side acknowledgement timing, reconnect/replay hardening, queue
  diagnostics, and safer handling for long-running agent output.
- Improved the terminal and agent workbench boundaries so UI lives under the
  built-in extension while shared protocol/session behavior lives in platform
  and backend services.
- Added stronger terminal reliability diagnostics for received bytes,
  acknowledged bytes, pending bytes, queued bytes, queue peaks, reconnects, and
  websocket close causes.
- Moved Problems into an editor tab opened from the status bar instead of a
  modal-like panel, keeping it closer to how a serious IDE treats diagnostics.
- Strengthened the Problems panel with better presentation helpers, diagnostic
  cache ownership, copy actions, and project-aware diagnostics export for agent
  workflows.
- Upgraded the Test Explorer workbench with project-aware provider discovery,
  filtered test roots, richer sidebar/details/output surfaces, and status bar
  access.
- Added broader built-in language manifests for the extension registry,
  including Astro, Bash, CSS, Docker, GraphQL, HTML, JSON, MDX, Prisma, Svelte,
  Tailwind, Vue, YAML, and the existing compiled/server-backed languages.
- Improved workspace open performance by unblocking non-critical services and
  reducing startup work that made local folder selection feel slower than it
  should.
- Warmed active LSP flows earlier and tightened React language ids so TSX/JSX
  keep React-aware editor behavior while language servers receive the correct
  document identity.
- Fixed React runtime resolution for editor TypeScript/JSX files so the LSP no
  longer reports missing `react/jsx-runtime` for valid React projects.
- Added the rich syntax coloring architecture: TextMate/Shiki grammar loading,
  LSP semantic token overlays, Axon semantic decorations, capture-based theme
  routing, bracket color control, and language-specific fallbacks.
- Added a token inspector for debugging real editor color output, including
  Monaco token class, rendered color, active syntax count, semantic selector,
  expected color, TextMate readiness, and grammar/CSP errors.
- Fixed the Electron renderer CSP so the inlined Oniguruma WebAssembly engine
  can load, allowing the TextMate grammar pipeline to actually power rich
  TSX/JSX and other language colors.
- Added Python import/alias/class/member fallbacks and shared member-access
  fallbacks for languages such as Go so method/property chains no longer collapse
  to generic white identifiers.
- Added capture aliases for imported theme syntax keys such as `diff.plus` and
  `diff.minus`, keeping Ayu/One-style syntax maps connected to Axon's editor
  token pipeline.
- Documented the token-coloring architecture and the long Monaco semantic
  highlighting issue that led Axon to own its final decoration paint layer.
- Improved Markdown preview behavior with smoother in-document hash navigation,
  better blockquote rendering, media support, and live preview-tab updates from
  dirty Monaco models without closing and reopening the preview.
- Fixed stale Git watcher refreshes so source control and file state do not
  keep using outdated workspace information after filesystem changes.
- Restored modal sizing/layout regressions across Settings, Source Control, and
  Extensions after the previous modal performance work.
- Improved Git previews with media rendering and corrected close-button behavior
  so pane-level close actions do not close the whole modal.
- Added a stronger source-control graph/editor pass and kept Source Control
  surfaces behind the built-in Git contribution boundary.
- Added startup, build, release, extension activation, terminal health, and
  renderer diagnostics so failures show useful phase-specific causes instead of
  vague package or runtime errors.
- Fixed Windows package-build execution by using the active npm exec path,
  preventing `npm.cmd` spawn failures in CI/release builds.
- Updated architecture documentation for the current production IDE migration
  and added detailed syntax-coloring notes under `docs/`.

## v1.2.6

- Fixed the code-review findings from the Axon review pass, including editor,
  file, save, LSP, formatting, and UI edge cases that were called out in the
  root review notes.
- Stabilized editor save and dirty-file behavior so saving a file no longer
  jumps the editor to the bottom of the buffer.
- Improved Monaco decorations so repeated edits no longer stack deeper yellow,
  green, or red paint on the same changed range.
- Restored command/control-click definition navigation while keeping Monaco
  peek from stealing Axon's tab and pane navigation flow.
- Improved editor find behavior so selected text seeds search, focus stays in
  the find field while editing the query, and Monaco's native behavior is not
  broken by the custom shell.
- Reworked breadcrumbs so symbol popovers open again and snippet labels are not
  shown as breadcrumb symbols.
- Improved HTML, JSX, and TSX syntax/completion behavior, including HTML
  template completion support in `.html` files.
- Split slow settings surfaces into smaller theme-aware components and removed
  color override controls that made the modal heavier than it needed to be.
- Made modal overlays theme-aware without full opaque black screens, and
  removed expensive blur so Electron modals stay responsive.
- Added a full Source Control graph view with branch lanes, refs, hashes,
  authors, dates, lazy loading, and a right-pane close action that closes only
  the active file or graph view.
- Collapsed advanced Git workflow controls by default so Source Control opens
  quickly and only loads branch, stash, conflict, and worktree details on
  demand.
- Split the oversized LSP feature module into a facade plus lifecycle and
  request modules, keeping every source file below the repository's size guard.
- Introduced the shared extension architecture with `packages/extension-api`,
  protocol/config/ipc packages, root-level `extensions/`, marketplace metadata,
  and example extension scaffolding.
- Moved built-in theme assets and terminal workbench code under the new
  extension-oriented layout so new implementation work lands in the migration
  architecture instead of the older app-only structure.
- Added built-in theme loading from extension manifests and removed the old
  fallback theme path so the app registry matches the built-in extension source.
- Improved the Extensions modal performance and marketplace/install UI,
  including installed/downloaded theme visibility and GitHub metadata links.
- Refactored the terminal workbench contribution so the app resolves terminal
  panel/profile metadata from the extension registry before mounting the UI.
- Refactored the `axon` CLI agent into focused composer, prompt, model picker,
  terminal helper, and banner modules.
- Added a full-width Axon terminal header, animated tagline, polished slash
  command picker, and repo-local dev CLI rebuild during `npm run dev`.
- Updated architecture documentation to describe the current production IDE
  structure and the migration from the previous app-centric layout.
- Bumped the welcome tab theme picker to show twelve built-in internal themes.

## v1.2.5

- Added tabbed onboarding so the welcome experience behaves like a real editor
  tab instead of a detached one-time panel.
- Added sidebar docking so the file/source-control/sidebar rail can live on
  the right side of the editor and persist as an app-wide preference.
- Added editor font zoom shortcuts with command/shift plus and minus so text
  size can be adjusted from the keyboard.
- Improved the `axon` terminal composer with a fuller text box, multiline
  input, Escape interruption, and a cleaner local-command flow.
- Hardened `axon .` and terminal workspace handoff so CLI-opened folders route
  through the same workspace loading path as the folder picker.
- Added built-in One and Solarized theme families and moved built-in theme
  source assets under `editor/public/assets/themes`.
- Removed unused React starter SVG assets from the renderer bundle.
- Made more editor chrome theme-aware, including sidebar hover/active states,
  workspace root headers, tab surfaces, markdown preview, errors, modals, and
  the AI sidebar.
- Fixed folder picker/open modal readability on light themes by replacing
  hard-coded dark colors with Axon theme tokens.
- Reduced gitignored sidebar dimming so ignored files and folders stay readable
  while still looking muted.
- Fixed expanded sidebar folders after external disk moves by refreshing their
  lazy child caches when the workspace watcher publishes a fresh tree.
- Added a dedicated fixes section to the release notes so the shipped
  regression fixes and UI corrections are easy to scan separately from the
  feature work.

## v1.2.4

- Added interactive `axon` terminal sessions so running `axon` without
  arguments starts a workspace-aware local conversation instead of printing
  usage text.
- Added saved terminal conversations with `axon resume` and `axon resume :id`
  so workspace sessions can be listed and restored from the command line.
- Added slash commands, model selection, custom prompt rendering, and streaming
  status polish to the terminal agent experience.
- Carried conversation history and project context through CLI requests so
  follow-up prompts stay tied to the current workspace.
- Hardened local agent prompts against placeholder paths, fake file counts,
  invented URLs, and missing project facts.
- Split main-process startup into a tiny boot splash entry and the full app
  bootstrap so the splash appears before heavier editor services load.
- Switched workspace watchers to native filesystem events by default, with
  polling kept behind `AXON_WATCH_USE_POLLING`.
- Kept external disk changes responsive with atomic watcher handling and short
  debounce windows.
- Stopped project-wide diagnostics from running during workspace open and
  watcher bursts so startup stays lightweight.
- Delayed active-file language-server startup instead of starting every
  relevant server during restore.
- Split Monaco language ids from LSP language ids so TSX and JSX render with
  Monaco's editor support while syncing to language servers as React documents.
- Added TypeScript completion resolve support so package auto-import edits from
  libraries such as `lucide-react` can be applied correctly.
- Added Tailwind variant-aware completions so prefixes such as `hover:` suggest
  proper utility classes.
- Attached Tailwind alongside web language servers so Tailwind warnings and
  hover content flow through Axon's LSP pipeline.
- Preserved diagnostics per language server before merging them by file so
  Tailwind and TypeScript diagnostics do not overwrite each other.
- Added bundled Prettier fallback formatting for common editor languages when
  an LSP formatter is unavailable or returns no edits.
- Restored Monaco's native editor hover UI while keeping improved LSP and
  Tailwind hover data.
- Improved Axon Dark and Sora syntax colors with stronger separation for
  functions, methods, types, properties, parameters, JSX tags, and constants.
- Added a pre-React drag strip for early startup and restored renderer
  app-region chrome so the app remains draggable after React loads.
- Fixed Git history avatar fallback handling so commit history keeps a stable
  author image path.

## v1.2.3

- Fixed legacy local-provider prompts so prior conversation turns are passed to
  the model for follow-up context.
- Added a timeout to the non-streaming local-provider request path so a stalled
  local model cannot hang forever.
- Hardened edit proposal application by rejecting paths outside the current
  workspace and stripping multi-file edit proposal JSON correctly.
- Added a project-context token budget trim before sending context packs to
  local models.
- Kept Ask Axon command entry points behind workspace trust because local agent
  tools can read and search project files.
- Added the first `axon` terminal companion build, with `axon .`,
  `axon ask`, and `axon commit` routed through `axon-core`.
- Added `axon fix`, which reads exported editor Problems, streams a local fix
  request, applies edit proposals inside the workspace, and lets watchers/LSP
  refresh diagnostics.
- Added the `~/.axon/core.port` contract so the terminal command can find the
  running backend without hardcoded discovery.
- Added `~/.axon/diagnostics.json` export from the renderer so terminal agent
  commands can work from the same Problems data shown in Axon.
- Improved packaged cold start by showing the editor window before waiting for
  bundled `axon-core` health.
- Added the first Axon status-bar identity pass with an animated accent strip,
  stronger active status controls, and a tighter footer treatment.
- Restored richer Monaco semantic token colors so functions, methods, classes,
  interfaces, parameters, and properties get distinct syntax colors.
- Removed the global Monaco foreground override that flattened token classes
  back to the default editor text color.
- Restored Git color on sidebar file and folder names while keeping the newer
  dot and status-label indicators.
- Enabled scrolling beyond the last editor line so users can keep reading and
  editing with breathing room at the bottom of the buffer.
- Updated core packaging so releases build and ship both `axon-core` and the
  `axon` CLI binary.
- Added an app-owned command-line tool prompt so macOS users can install or
  update `/usr/local/bin/axon` from Axon instead of discovering `command not
  found` in the terminal.
- Renamed the local development copy source to `AXON_FEATURES_AND_WORK.md` so
  it describes shipped features and active work for the future website.

## v1.2.2

- Added project-aware Axon Agent tools in `axon-core` for listing workspace
  files, reading project files, and searching project text.
- Routed Ask Axon through a backend tool-aware local model flow so project
  questions can be answered from filesystem tool results instead of a large
  renderer-built prompt.
- Added a fallback project probe for smaller local models that try to answer
  project questions without calling tools.
- Removed renderer-side project context preloading so the chat UI starts
  streaming without waiting on a large workspace context pack.
- Started the local Axon models runtime during app startup when it is installed
  but not already running.
- Improved packaged macOS runtime discovery by checking common Ollama install
  paths outside the GUI app `PATH`.
- Added workspace-scoped Ask Axon conversation sessions with switching, new
  conversations, and confirmed per-conversation clearing.
- Split Ask Axon conversation picker, message list, and clear-confirmation UI
  into focused components to keep sidebar files maintainable.

## v1.2.1

- Added fuller local Git workflows: branch creation/checkout, stash create/apply
  /pop/drop, merge conflict listing and resolution helpers, worktree controls,
  and a compact commit graph.
- Added multi-root workspace foundations with a workspace overview surface for
  switching roots and scanning root status.
- Added advanced language tooling surfaces for definitions, references, rename,
  formatting, language-server status, file symbols, and TSX-aware editor
  behavior.
- Added a Test Explorer with provider discovery, per-target runs, output
  streaming, and run result feedback.
- Fixed Cmd+P so it indexes project files directly instead of only searching
  folders that were already expanded in the lazy sidebar tree.
- Made Cmd+P file-first by default, with `>` reserved for command search.
- Broadened project-file indexing exclusions across dependency, build, cache,
  mobile, native, Python, Rust, Go, Java, .NET, and Zig project folders.
- Added Go cache exclusions for `.gocache`, `.gochache`, and `.go-build`.
- Fixed Git stash listing by parsing a stable stash format so `WIP on main`
  entries show up with apply, pop, and drop actions.
- Clarified the stash icon tooltip so it explains that stashing saves
  uncommitted changes and hides them from Source Control.
- Reduced sidebar Git color intensity by showing Git state as a small dot and
  label instead of tinting the entire filename row.
- Made deleted Git state win over added state when files move through
  create/delete transitions.
- Kept TSX files on Monaco's supported TypeScript language id while preserving
  React-aware completion behavior through the `.tsx` file path.

## v1.2.0

- Kept sidebar file operations in sync locally when files or folders are
  created, renamed, moved, or deleted.
- Restored root-level context actions when a workspace has content.
- Improved Git status parsing with NUL-delimited output so paths with spaces
  and media filenames are read correctly.
- Kept renamed and moved Git tree decorations aligned with real filesystem
  paths.
- Added font-family previews inside search dropdown entries.
- Replaced the workspace trust revocation browser confirm with a custom Axon
  modal that explains disabled execution surfaces.
- Clarified cursor blinking settings, including the `expand` mode.

## v1.1.9

- Stabilized terminal replay and reconnect handling so long-running terminal
  sessions keep visible output.
- Kept multiline terminal input on a bracketed-paste path so `Shift+Enter`
  inserts a newline instead of submitting early.
- Fixed packaged Node-backed language servers so they launch from
  `app.asar.unpacked` real filesystem paths.
- Completed packaged language-server dependency resolution for nested runtime
  packages and runtime `doc/` folders.
- Verified packaged Pyright, HTML, CSS, JSON, YAML, Go, Rust, and C++ language
  servers from release bundles.
- Improved cold LSP completion behavior while servers are still initializing.
- Added workspace/configuration responses for Pyright and common server-side
  LSP requests.
- Improved Python virtual environment configuration flow so project imports
  resolve more reliably in packaged Axon.

## v1.1.8

- Increased integrated terminal scrollback so long AI and TUI sessions keep
  much more output instead of dropping older text.
- Added pinned editor tabs, including context menu pin/unpin actions and
  restore-safe layout normalization for older saved sessions.
- Added a custom in-editor Find surface for `Cmd+F` / `Ctrl+F` with next,
  previous, Escape close, and highlighted matches.
- Added external Finder/Explorer drag and drop into the sidebar, including
  workspace root imports, folder imports, and no-workspace folder selection.
- Made Git status refresh faster after filesystem changes so sidebar colors
  update more quickly for created, modified, and deleted files.
- Fetched full Git history and rendered Source Control/Git History diffs with
  Monaco's diff editor using old/new file contents.
- Added better Git author avatar resolution and skeleton loading states for Git
  panels.
- Marked open tabs whose files were deleted from disk with a red strikethrough
  state.
- Hardened IPC shutdown guards and language-server failure reporting.

## v1.1.7

- Preserved terminal scroll position while switching terminal tabs.
- Fixed prompt wrapping and reconnect noise in the integrated terminal.
- Routed confirmed terminal links through the default browser handler.
- Fixed New Window after the main-process architecture split.
- Adjusted unsigned Windows update behavior for Axon's personal builds.
- Moved Spotify toward Axon's built-in managed client flow and removed the
  manual user-facing client ID input.
- Added Spotify device discovery, selected-device playback, and playlist
  infinite scrolling.
- Added the first Axon Agent right-sidebar surface with a status-bar toggle
  controlled by AI settings.
- Fixed packaged language-server resolution for npm-backed bundled servers.

## v1.1.6

- Split the large main and renderer files into feature-oriented folders while
  preserving existing behavior.
- Improved terminal shell startup, environment loading, keepalive handling, and
  binary PTY output transport.
- Added managed language-server verification to release builds.
- Improved TypeScript SDK resolution and cross-file definition navigation.
- Added the full Git History sidebar flow with commit details and editor diff
  views.
- Moved Files, Git History, and Spotify switches into the status bar with
  separators.
- Added Spotify sidebar and floating player state, artwork, and settings
  persistence.
- Added release packaging checks so managed language-server bundles are present
  before desktop artifacts are built.

## v1.1.5

- Kept terminal sessions alive across renderer WebSocket reconnects.
- Added a packaged core watchdog so the bundled backend can restart if it stops
  responding.
- Preserved native Windows window controls while shifting Axon toolbar controls
  away from them.
- Fixed Windows workspace labels so the titlebar shows the folder name instead
  of the full path.
- Prevented invalid placeholder paths from reaching Source Control Git
  commands.
- Added inline sidebar creation for files and folders with duplicate-name
  feedback.
- Added a fixed workspace-root create/drop strip and sidebar drag resizing.
- Hid workspace/file-specific actions until a folder or file is active.

## v1.1.4

- Added a shared renderer backend URL helper so file APIs and terminal
  WebSocket sessions resolve the same Axon core origin.
- Added terminal backend health retries before opening a terminal WebSocket so
  startup races do not immediately close new terminal tabs.
- Improved terminal backend failure messaging when Axon core is not reachable.
- Fixed terminal keyboard input after delayed WebSocket connection setup.
- Restored a draggable top toolbar region while keeping toolbar buttons
  clickable.
- Fixed malformed sidebar header classes that could break workspace chrome and
  drag-region styling.

## v1.1.3

- Added Python virtual environment selection in Settings so Pyright can resolve
  project imports from `.venv`, `venv`, or another selected environment.
- Added Python interpreter detection from the selected virtual environment and
  sent the resolved interpreter settings to Pyright during initialization and
  configuration refresh.
- Added a Language Servers restart action so Python import settings can be
  reloaded without restarting the whole editor.
- Added immediate Python built-in completions for common names such as `print`
  while the external language server is still starting.
- Improved first-request LSP completion behavior by auto-starting the matching
  server and waiting briefly for initialization before returning an empty
  result.
- Added LSP server logs to the Output panel so missing runtimes, bad virtualenv
  paths, and server startup errors are visible inside Axon.
- Added clearer Language Server Settings statuses for bundled, running,
  missing, and failed-start servers.
- Added runtime requirement messages for servers that still depend on a project
  runtime such as Python virtualenvs, JDK, or .NET.
- Documented how Python virtual environment selection works and when to restart
  the language server.

## v1.1.2

- Added broader active LSP routing for Go, Rust, Python, C/C++, Java, C#,
  Kotlin, PHP, Lua, Docker, Tailwind CSS, and TypeScript/JavaScript.
- Added managed language-server bundling for Go `gopls`, Rust
  `rust-analyzer`, C/C++ `clangd`, Java `jdtls`, C# OmniSharp, Kotlin
  `kotlin-language-server`, and Lua `lua-language-server`.
- Added bundled npm-backed language servers for Python `pyright`, PHP
  `intelephense`, Docker, Tailwind CSS, and TypeScript/JavaScript.
- Updated release packaging so GitHub Actions builds platform-specific managed
  server bundles before Electron packages each desktop artifact.
- Pinned macOS release runners so Intel builds get `darwin-x64` server bundles
  and Apple Silicon builds get `darwin-arm64` server bundles.
- Expanded file and folder icon mappings for image, photo, screenshot, SVG,
  video, and broad media asset paths.
- Documented that GitHub release assets include their matching managed
  language-server bundle, while source checkouts recreate generated binaries
  locally.
- Fixed Linux release bundling by extracting Open VSX `.vsix` language-server
  downloads as zip archives.
- Fixed Windows release bundling by detecting `OmniSharp.exe` in the managed C#
  language-server archive.

## v1.1.1

- Fixed development startup so Vite stays on port `5173` instead of silently
  shifting to another port while Electron still loads the old URL.
- Added a development-only Electron single-instance guard so repeated
  `npm run dev` launches focus the existing dev app instead of leaving multiple
  Electron Dock icons.
- Added NVM Node version discovery to Axon's integrated terminal PATH fallback
  so `node` and `npm` are available even when the app is launched outside a
  fully configured shell.

## v1.1.0

- Added a bundled local extension system path so Axon can ship default
  extension packages alongside the packaged app.
- Added bundled Axon theme extensions for Arctikai, Anysphere, Apathy,
  Apathetic Ocean, and Minted.
- Included bundled extensions in Electron Builder packaging so shipped themes
  are available in development and packaged builds.
- Added Monaspace Nerd Font families for Neon, Argon, Krypton, Radon, and
  Xenon, with core weights available from ExtraLight through ExtraBold.
- Added Monaspace Nerd Font presets for editor and terminal usage.
- Hardened extension theme reload so broken theme contributions cannot crash
  Monaco theme registration.

## v1.0.8

- Added a real theme system under `editor/src/renderer/lib/themes/` with
  separate Axon Dark, Sora, Zed Dark, Catppuccin Mocha, and Ayu Dark modules.
- Added Appearance Engine v1 with UI tokens and syntax-color tokens defined
  together by each built-in theme.
- Added richer syntax-color tokens for comments, strings, numbers, keywords,
  functions, methods, classes, types, interfaces, variables, constants,
  operators, brackets, imports, JSX tags, and attributes.
- Added live syntax-color and UI-token overrides through settings JSON and the
  Settings UI, with overrides layered on top of built-in themes instead of
  hardcoding Ayu Dark as a default override.
- Added font style presets, font weight, and live editor/UI/terminal font
  updates while keeping letter spacing fixed at 0.
- Added LSP hover support through Monaco's native hover cards.
- Added LSP-backed go-to-definition and find-references providers for
  TypeScript/JavaScript, Go, Rust, Python, and C/C++.
- Added LSP-backed rename symbol and format document commands through the
  command palette.
- Kept language-server responses normalized in the main process before crossing
  IPC, which keeps the renderer contract small and safer for future AI usage.

## v1.0.7

- Added richer LSP completion handling with snippets, text edits, commit
  characters, preselect, and additional edits.
- Added instant local-symbol completions so the autocomplete popup has useful
  prefix matches before an external language server responds.
- Added live LSP diagnostics plumbing into the Problems panel.
- Added bundled TypeScript/JavaScript language-server dependencies for packaged
  editor builds.
- Improved workspace search speed with request cancellation, early result caps,
  and cached query results.
- Excluded generated Go caches, common dependency/build folders, media files,
  archive files, font files, source maps, and binary content from workspace
  search previews.
- Replaced plain loading text with skeleton loading states.
- Improved search result and autocomplete popup readability.
- Fixed Markdown preview links so external URLs open in the system handler and
  local Markdown links open as Axon files instead of navigating the app window.

## v1.0.6

- Added the first LSP-backed completion path.
- Added TypeScript/JavaScript completion startup from active files.
- Improved Monaco completion popup behavior and styling.

## v1.0.5

- Improved updater behavior for unsigned personal builds.
- Added clearer update states and release-note handling.
- Fixed packaged app asset and icon loading issues.

## v1.0.4

- Added background update download flow.
- Improved release/download documentation.
- Fixed workspace folder switching and sidebar placement issues.

## v1.0.3

- Added HTML preview foundations.
- Added live preview target handling and browser-opening support.

## v1.0.2

- Improved file icons and Git diff refresh behavior.
- Fixed native quit cleanup issues.

## v1.0.1

- Improved Markdown preview rendering.
- Added Markdown code block copy feedback.
- Added release workflow notes.

## v1.0.0

- First packaged Axon release.
- Included core editor, file tree, split panes, terminal, settings, Git basics,
  Markdown preview, and packaged Go backend startup.
