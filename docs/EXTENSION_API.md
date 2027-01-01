<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon API Inventory and Previews Design

Axon has several APIs with separate ownership. `@axon/extension-api` is only the
extension contract. Previews, tabs, terminals, agents, workspace access, and the
other capabilities are their own APIs or internal workbench layers.

## Existing APIs

### Shared contract packages

| Package | Ownership |
| --- | --- |
| `@axon/extension-api` | Extension manifests, contributions, activation context, runtime capability contracts |
| `@axon/previews-api` | Preview request, result, and registry contract |
| `@axon/tabs-api` | Tab open, close, reveal, list, and active-tab contract |
| `@axon/terminal-api` | Terminal profiles, sessions, input, resize, exit, and event contract |
| `@axon/agent-api` | Host agent open, message, cancel, conversation metadata, tool, and event contract |
| `@axon/workspace-api` | Workspace roots, files, search, index, watchers, and index provider contract |
| `@axon/git-api` | Git status, diffs, history, graph, branches, stashes, conflicts, worktrees, actions, and UI opens |
| `@axon/settings-api` | Settings reads, defaults, updates, resets, previews, change events, and UI opens |
| `@axon/tasks-api` | Workspace task list, run, stop, output and finish events, and Task Runner opening |
| `@axon/testing-api` | Test discovery, provider and target runs, stop, output and finish events, and Test Explorer opening |
| `@axon/debug-api` | Adapter listing, debug session start and stop, DAP requests, session events, and Debugger modal opening |
| `@axon/languages-api` | Language server status and lifecycle, diagnostics refresh, managed tool status, diagnostics and log events, and Language Tools opening |
| `@axon/webview-api` | Opening an extension's own packaged webview tab |
| `@axon/storage-api` | Extension global and workspace key-value storage |
| `@axon/output-api` | Appending validated output entries, reading bounded output snapshots, and opening the Output panel |
| `@axon/toast-api` | Showing and dismissing validated workbench toasts with optional images and link or Markdown preview actions |
| `@axon/protocol` | Terminal wire protocol and replay constants |
| `@axon/ipc` | Shared IPC channel names between main and preload |
| `@axon/config` | Shared repository and extension path conventions |

### Backend APIs

| API | Current state |
| --- | --- |
| `axon-core` HTTP API | 20 routes covering health, filesystem, AI, and sessions |
| `axon-pty-host` API | 5 terminal control and WebSocket routes |
| OpenCode MCP bridge | Loopback JSON-RPC with `initialize`, `tools/list`, and `tools/call` |

### Internal `window.axon` bridge

This is the preload bridge used by the renderer. It is not public extension API.
It currently covers:

- workspace and filesystem read/write
- workspace sessions and workspace roots
- file watchers
- local asset tickets and `axon://` URLs
- HTML preview target, reload, console, and external browser open
- extension discovery, activation, commands, install, enablement, README assets
- terminal tickets, terminal window control, and command history
- Git status, diff, history, graph, branches, stashes, conflicts, worktrees
- LSP lifecycle, diagnostics, navigation, completion, formatting, rename
- AI chat, streaming, models, inline completion, agent conversations
- tasks and test discovery/execution
- debugger sessions and DAP events
- planning board documents, items, and changes
- settings read/update/preview
- updates, shell links, clipboard, and window state
- Spotify and code snapshot helpers

### Renderer and workbench APIs that already exist

| API | Where it lives | What it does today |
| --- | --- | --- |
| Tabs and layout API | `@axon/tabs-api`, `layoutManager.ts`, `tabIdentity.ts`, `useTabsController.ts` | Open, close, split, move, pin, and replace tabs; resolve virtual tab paths, labels, and tooltips; expose host-routed tab operations to extensions |
| Agent tab tools | `AI_UI_TOOL_SPECS`, `runAgentUiTool` | `open_file`, `open_pdf`, and `close_file` let the agent operate tabs through shared path resolution |
| Previews API | `MarkdownPreview`, `MarkdownPreviewTab`, `HtmlPreview`, `MediaPreview`, `PdfPreview`, `BinaryFilePreview` | Reusable preview renderers used by editor tabs, Git modals, Planning drawer, and Update modal |
| HTML preview server | `HtmlPreviewServer` | Authenticated loopback server, static file serving, live reload events, console capture |
| Agent API | `@axon/agent-api`, `extensions/builtin/agent`, main AI handlers | Chat sidebar, conversation persistence, tool cards, tool approval, extension tools, UI tool execution, planning tools |
| Terminal API | `@axon/terminal-api`, terminal workbench, `platform/terminal`, PTY host | Terminal tabs, profiles, host-managed extension sessions, xterm rendering, websocket transport, replay and acknowledgements |
| Workspace API | `@axon/workspace-api`, workspace host, sidebar tree, workspace roots, watchers, workspace index | File tree, folder operations, search, index providers, trust checks, and host-routed extension workspace operations |
| Git extension API | `@axon/git-api`, Git host, Git extension and main Git handlers | Repository queries, mutations, and host-owned Source Control, diff, graph, and history UI opens |
| Settings extension API | `@axon/settings-api`, Settings host, main Settings handlers and Settings extension | Settings reads, defaults, updates, resets, preview broadcasts, change events, and Settings UI opens |
| Tasks extension API | `@axon/tasks-api`, Tasks host, TaskManager and Tasks extension | Task discovery, run start and stop, output and finish events, and Task Runner opening |
| Testing extension API | `@axon/testing-api`, Testing host, TestManager and Testing extension | Test discovery, run start and stop, output and finish events, and Test Explorer opening |
| Debug extension API | `@axon/debug-api`, Debug host, DAP session manager and Debugger extension | Adapter listing, session start and stop, DAP requests, snapshot events, and Debugger modal opening |
| Languages extension API | `@axon/languages-api`, Languages host, LSP handlers and Language Tools extension | Language server status, lifecycle actions, diagnostics refresh, tool status, diagnostics and log events, and Language Tools opening |
| Webview extension API | `@axon/webview-api`, Webview host, ExtensionWebviewServer and ExtensionWebview | Opening an extension's own packaged webview tab in the invoking window |
| Storage extension API | `@axon/storage-api`, Storage host and runtime invocation context | Global and workspace key-value storage with extension isolation and atomic JSON persistence |
| Output extension API | `@axon/output-api`, Output host and runtime capability | Appending extension-attributed entries, bounded output snapshots, and Output panel opening |
| Toast extension API | `@axon/toast-api`, Toast host and runtime capability | Showing validated transient toasts with optional images, external links, and remote Markdown preview actions |
| Git API | Git extension and main Git handlers | Status, diff, graph, history, branches, stashes, conflicts, worktrees |
| LSP API | Main LSP services and renderer services | Language server lifecycle, diagnostics, completion, hover, definitions, references, rename, formatting |
| Problems and diagnostics API | Problems extension and diagnostic cache | Monaco markers, LSP diagnostics, project diagnostics, navigation |
| Tasks API | Main task manager and Tasks extension | Task discovery, providers, execution, output and finish events |
| Testing API | Main test manager and Testing extension | Test discovery, running, stopping, output and finish events |
| Debugger API | Main DAP manager and Debugger extension | Debug sessions, breakpoints, events, adapter status |
| Settings API | Main settings service and Settings extension | Settings read/update, live preview, settings window sync |
| Planning API | Planning extension and main planning handlers | Board documents, cards, canvas items, undo/redo, agent board tools |
| Themes API | Theme resolver and registry | Built-in and extension themes, token resolution |
| Commands API | `AXON_COMMANDS`, command runner, command palette | Command identity, menu and palette execution, extension command aliases |
| Webview API | Extension webview host and server | Extension webview tabs with local server, console forwarding, assets |
| Output and panel API | Workbench app shell | Output entries, bottom panel tabs, task and preview output routing |
| Asset protocol API | `axon://` protocol and asset tickets | Authorized local file reads for media, PDF byte ranges, and extension README assets |

## Ownership Direction

The extension API should compose capability handles from separate APIs instead
of defining every capability itself:

| API | Owner | Responsibility |
| --- | --- | --- |
| Extension API | `packages/extension-api` | Manifest, activation, lifecycle, capability registration |
| Previews API | `packages/previews-api` | Preview requests, results, host contract, built-in preview kinds |
| Tabs API | `packages/tabs-api` | Open, close, reveal, inspect tabs and files |
| Terminal API | `packages/terminal-api` | Profiles, session creation, input, resize, kill, events |
| Agent API | `packages/agent-api` | Agent open, prompts, cancellation, conversation metadata, extension tools, events |
| Workspace API | `packages/workspace-api` | Files, search, roots, indexing, watchers |
| Git API | `packages/git-api` | Status, diff, history, branches, actions, Git UI opens |
| Settings API | `packages/settings-api` | Read, update, reset, preview settings, change events, Settings UI opens |
| Tasks API | `packages/tasks-api` | Task discovery, runs, stop, events, Task Runner opening |
| Testing API | `packages/testing-api` | Discovery, runs, stop, events, Test Explorer opening |
| Debug API | `packages/debug-api` | Adapter listing, sessions, DAP requests, stop, events, Debugger modal opening |
| Languages API | `packages/languages-api` | Language server status and lifecycle, diagnostics refresh, tool status, diagnostics and log events, Language Tools opening |
| Webview API | `packages/webview-api` | Open an extension's own packaged webview tab |
| Storage API | `packages/storage-api` | Global and workspace extension key-value storage |
| Output API | `packages/output-api` | Extension output entries, bounded snapshots, Output panel opening |
| Toast API | `packages/toast-api` | Workbench toasts, action routing, and remote Markdown previews |

`AxonExtensionApi` exposes `api.previews` typed from `@axon/previews-api`,
`api.tabs` typed from `@axon/tabs-api`, `api.terminals` typed from
`@axon/terminal-api`, `api.agents` typed from `@axon/agent-api`,
`api.workspace` typed from `@axon/workspace-api`, `api.git` typed from
`@axon/git-api`, `api.settings` typed from `@axon/settings-api`,
`api.tasks` typed from `@axon/tasks-api`, `api.testing` typed from
`@axon/testing-api`, `api.debug` typed from `@axon/debug-api` alongside its
existing debug provider registration surface, `api.languages` typed from
`@axon/languages-api`, `api.webview` typed from `@axon/webview-api`,
`api.storage` typed from `@axon/storage-api`, `api.output` typed from
`@axon/output-api`, and `api.toasts` typed from `@axon/toast-api`. None of
those capability request types live in `@axon/extension-api`.

## Host-Owned Previews

### Principles

- Callers send serializable preview requests. They never import React
  components, Tailwind classes, theme tokens, or `window.axon`.
- Axon owns every preview component, its styling, asset authorization, and the
  HTML preview server.
- The host picks the concrete surface. Today a preview opens in a dedicated
  virtual editor tab; the API does not promise a modal, panel, or DOM handle.
- `previews.open` resolves only after the renderer confirms the preview tab
  mounted. A missing window, untrusted workspace, or malformed request returns
  `ok: false` with a message.
- Preview payloads stay in renderer memory. The virtual tab path stores only
  the preview id and title, so large markdown content is not written into the
  persisted layout and restored tabs cannot resurrect stale extension data.

### Public Contract

`@axon/previews-api` exports these types:

```ts
export type BuiltinPreviewKind =
  | "markdown"
  | "html"
  | "media"
  | "pdf"
  | "binary";

export interface MarkdownPreviewOpenRequest {
  kind: "markdown";
  content: string;
  filePath?: string;
  folderPath?: string | null;
  title?: string;
}

export interface FilePreviewOpenRequest {
  kind: "html" | "media" | "pdf" | "binary";
  filePath: string;
  folderPath?: string | null;
  title?: string;
}

export interface PreviewOpenResult {
  ok: boolean;
  message: string;
  previewId?: string;
}

export interface PreviewRegistry {
  open(request: PreviewOpenRequest): Promise<PreviewOpenResult>;
}
```

`@axon/extension-api` exposes the registry as `api.previews`.

### Example

```ts
context.subscriptions.push(
  api.commands.registerCommand("example.preview", (content) => {
    const markdown =
      typeof content === "string"
        ? content
        : "# Axon extension preview\n\nRendered by the host.";
    return api.previews.open({
      kind: "markdown",
      content: markdown,
      title: "Extension preview",
    });
  }),
);
```

### Request Flow

1. An extension calls `api.previews.open(request)` from the runtime host.
2. `runtimeHost` attaches the originating renderer id through
   `AsyncLocalStorage` so concurrent commands from two windows cannot cross
   previews.
3. The main preview host validates the request, creates a preview id, sends
   `extensions:previewOpen` to that renderer, and waits for
   `extensions:previewOpenResult`.
4. The renderer checks workspace trust for file-backed previews, stores the
   request in memory, opens an `axon-extension-preview:` tab, and reports the
   result back to main.
5. `PaneInstance` mounts `ExtensionPreviewHost`, which selects the Axon-owned
   built-in component for the requested kind.

### Built-In Mapping

| Request kind | Host renderer | Notes |
| --- | --- | --- |
| `markdown` | `MarkdownPreview` | Accepts raw `content`, or a file path for media resolution |
| `html` | `HtmlPreview` | Uses the loopback preview server with workspace path checks |
| `media` | `MediaPreview` | Images and video through authorized local asset tickets |
| `pdf` | `PdfPreview` | Lazy-loaded PDF.js viewer with byte-range asset reads |
| `binary` | `BinaryFilePreview` | Safe fallback for unsupported binary files |

### Security Boundaries

- Main-process validation rejects unknown kinds, missing file paths, and
  non-string markdown content before any renderer event is sent.
- File-backed previews require a trusted workspace. Markdown content without a
  file path can render before a workspace is open.
- Local files still flow through the existing workspace capability checks,
  local asset tickets, and HTML preview server authorization. Extensions do not
  gain a new filesystem path.
- Preview requests are plain data. They cannot pass functions, components,
  module paths, or raw HTML strings into the renderer.

### Extension-Provided Previews

Custom file previews from third-party packages are not implemented yet. The
future contract should keep the same host-owned boundary: an extension
contributes a `previewProviders` entry and the isolated extension host returns
serializable render data, or a sandboxed webview renders the custom surface.
Third-party code should not be imported into the workbench renderer.

## Host-Owned Tabs

### Contract

`@axon/tabs-api` exports:

```ts
export interface TabOpenFileRequest {
  path: string;
  line?: number;
  column?: number;
}

export interface TabInfo {
  path: string;
  filePath: string | null;
  title: string;
  tooltip: string;
  active: boolean;
  virtual: boolean;
  fileBacked: boolean;
  pinned: boolean;
}

export interface TabsRegistry {
  openFile(request: TabOpenFileRequest): Promise<TabOpenResult>;
  close(request: TabCloseRequest): Promise<TabOpenResult>;
  reveal(path: string): Promise<TabOpenResult>;
  list(): Promise<TabInfo[]>;
  getActive(): Promise<TabInfo | null>;
}
```

### Request Flow

1. An extension calls `api.tabs.openFile`, `close`, `reveal`, `list`, or
   `getActive`.
2. `runtimeHost` attaches the originating renderer id through
   `AsyncLocalStorage` and calls the main tabs host.
3. The main tabs host validates the operation, creates a request id, sends
   `tabs:request` to that renderer, and waits for `tabs:result`.
4. `useTabsController` resolves relative paths, checks workspace trust for
   `openFile`, and mutates the layout through `layoutManager.ts`.
5. The renderer reports serialized `TabInfo` or an operation failure back to
   main, and the extension promise resolves.

### Security and Behavior

- `openFile` accepts workspace file paths only and rejects virtual tab URIs.
- Relative paths resolve against the active workspace root.
- File-backed opens require a trusted workspace.
- Close operations reuse the same dirty-tab confirmation and save flow as the
  tab bar, command palette, and pane close actions.
- `list` and `getActive` return serialized metadata only. Extensions never
  receive a `Layout` or `Pane` object.
- Known virtual tabs can be revealed or closed by their existing tab path, but
  extensions cannot invent arbitrary virtual tabs through `openFile`.

## Host-Owned Terminals

### Contract

`@axon/terminal-api` exports:

```ts
export interface TerminalProfile {
  title?: string;
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
}

export interface TerminalRegistry {
  registerTerminalProfile(
    profileId: string,
    provider: TerminalProfileProvider,
  ): TerminalDisposable;
  createSession(
    request: TerminalCreateSessionRequest,
  ): Promise<TerminalSessionResult>;
  sendInput(sessionId: string, data: string): Promise<TerminalActionResult>;
  resize(
    sessionId: string,
    cols: number,
    rows: number,
  ): Promise<TerminalActionResult>;
  killSession(sessionId: string): Promise<TerminalActionResult>;
  listSessions(): Promise<TerminalSessionInfo[]>;
  onData(listener: (event: TerminalDataEvent) => void): TerminalDisposable;
  onExit(listener: (event: TerminalExitEvent) => void): TerminalDisposable;
}
```

### Request Flow

1. An extension registers a profile provider or calls `createSession`,
   `sendInput`, `resize`, `killSession`, `listSessions`, `onData`, or `onExit`.
2. `runtimeHost` attaches the originating renderer id through
   `AsyncLocalStorage` and calls the main terminal host.
3. The terminal host validates the request, resolves the profile provider,
   merges profile and request environment values, and sends
   `terminal-api:request` to the renderer that owns the terminal panel.
4. `useTerminalApiHost` creates or controls the tab through the existing
   terminal session manager, which reuses the normal websocket and PTY path.
5. The renderer acknowledges `terminal-api:result`. Extension-managed sessions
   report `terminal-api:event` data and exit frames back to main.
6. Main checks session ownership before notifying listeners for that extension.

### Security and Behavior

- Extensions can only read, write, resize, list, or terminate sessions they
  created. User terminal tabs and other extensions' sessions stay inaccessible.
- Relative `cwd` values resolve against the active workspace root, and ticket
  creation still enforces workspace path containment.
- Profile commands, args, and env values are validated in main and again at the
  PTY host ticket boundary. Private Axon service environment keys are stripped
  even when an extension supplies overrides.
- Extension sessions appear in the normal terminal panel and use the same
  xterm, websocket, replay, and acknowledgement path as user terminals.
- Extension sessions do not reconnect after a shell exit; the extension receives
  one exit event with the reported exit code when available.
- `onData` and `onExit` subscriptions return disposables, and deactivation
  removes profile providers and listeners.

## Host-Owned Agent

### Contract

`@axon/agent-api` exports `AgentRegistry`:

```ts
export interface AgentRegistry {
  listAgents(): Promise<AgentInfo[]>;
  open(request?: AgentOpenRequest): Promise<AgentOpenResult>;
  sendMessage(
    request: AgentSendMessageRequest,
  ): Promise<AgentSendMessageResult>;
  cancel(request?: AgentCancelRequest): Promise<AgentActionResult>;
  listConversations(): Promise<AgentConversationInfo[]>;
  getActiveConversation(): Promise<AgentConversationInfo | null>;
  registerTool(
    definition: AgentToolDefinition,
    handler: AgentToolHandler,
  ): AgentDisposable;
  onEvent(listener: (event: AgentEvent) => void): AgentDisposable;
}
```

### Request Flow

1. An extension calls `api.agents.open`, `sendMessage`, `cancel`,
   `listConversations`, or `getActiveConversation`.
2. `runtimeHost` attaches the originating renderer id and calls the main Agent
   host.
3. The main Agent host validates the request, sends `agent-api:request` to the
   renderer, and waits for `agent-api:result`.
4. `useAgentApiHost` opens the sidebar when needed and delegates to the sidebar
   controller registered by `AxonAgentSidebar`.
5. The sidebar starts or cancels runs through the existing host chat stream and
   returns `conversationId` and `runId`.
6. Extension-started runs forward scoped events through `agent-api:event`.
7. Main checks run ownership before notifying that extension's event listeners.

### Tools

- `registerTool` stores a validated tool definition and handler through the main
  agent tool registry.
- Host tools keep reserved names such as planning, editor, and UI tool names.
- The local agent loop and OpenCode MCP bridge both include registered extension
  tools in their model tool catalog and route calls back through the registry.
- Deactivation removes registered tools and event listeners.

### Security and Scope

- Extensions can cancel only runs they started and list only conversation
  metadata for conversations created through the Agent API.
- Events are scoped to runs started by the calling extension.
- Extensions receive serializable events and tool results, never chat
  components, provider clients, or `window.axon`.
- Model provider selection, OpenCode session control, raw conversation message
  mutation, and approval policy stay host-owned and out of this API pass.

## Host-Owned Workspace

### Contract

`@axon/workspace-api` exports `WorkspaceRegistry`:

```ts
export interface WorkspaceRegistry {
  getRoots(): Promise<WorkspaceRootInfo[]>;
  getActiveRoot(): Promise<WorkspaceRootInfo | null>;
  readDirectory(
    request?: WorkspaceReadDirectoryRequest,
  ): Promise<WorkspaceDirectoryResult>;
  readFile(request: WorkspaceReadFileRequest): Promise<WorkspaceReadFileResult>;
  writeFile(request: WorkspaceWriteFileRequest): Promise<WorkspaceActionResult>;
  search(request: WorkspaceSearchRequest): Promise<WorkspaceSearchResult>;
  getIndex(request?: WorkspaceIndexRequest): Promise<WorkspaceIndexResult>;
  onDidChangeFiles(
    listener: (event: WorkspaceFilesChangedEvent) => void,
  ): WorkspaceDisposable;
  registerWorkspaceIndexProvider(
    providerId: string,
    provider: WorkspaceIndexProvider,
  ): WorkspaceDisposable;
}
```

### Example

```ts
context.subscriptions.push(
  api.commands.registerCommand("example.readWorkspace", (path) => {
    if (typeof path !== "string" || path.trim().length === 0) {
      return { ok: false, message: "A workspace path is required." };
    }
    return api.workspace.readFile({ path });
  }),
);

context.subscriptions.push(
  api.workspace.onDidChangeFiles((event) => {
    void event.rootPath;
    void event.changes;
  }),
);
```

### Request Flow

1. An extension calls `api.workspace.getRoots`, `getActiveRoot`,
   `readDirectory`, `readFile`, `writeFile`, `search`, or `getIndex`.
2. `runtimeHost` attaches the originating renderer id through
   `AsyncLocalStorage` and calls the main Workspace host.
3. The main Workspace host validates the request, sends
   `workspace-api:request` to that renderer, and waits for
   `workspace-api:result`.
4. `useWorkspaceApiHost` resolves relative paths against the active root,
   selects the longest matching open root, enforces workspace trust, and reuses
   the existing file tree, file read/write, content search, and workspace index
   services.
5. The renderer reports the serialized result back to main, and the extension
   promise resolves.
6. Folder watcher events flow from `onFolderChanged` through
   `workspace-api:event`; main delivers them only to listeners registered for
   that renderer.

### Security and Behavior

- Directory, file, search, and index operations require a trusted workspace.
  Root queries remain available so extensions can inspect trust state before
  asking for content.
- Relative paths resolve against the active root, nested workspace roots win
  over their parent root, and absolute paths must stay inside an open root.
- Virtual tab URIs and `..` path segments are rejected before any workspace
  request reaches core or the filesystem.
- File writes reuse the main workspace capability checks and existing watchers,
  so extensions never receive raw filesystem handles or `window.axon`.
- File-change subscriptions are scoped to the renderer that registered them and
  are removed when the disposable is torn down or the extension deactivates.
- `registerWorkspaceIndexProvider` keeps the existing provider registration
  contract for runtime diagnostics. Provider execution still waits on the
  isolated extension-host process.

## Host-Owned Git

### Contract

`@axon/git-api` exports `GitRegistry` with requests using an optional
`rootPath` that defaults to the active workspace root:

- `getStatus`, `getDiff`, `getFileBase`, `getBlame`, `getHistory`,
  `getCommitDetail`, `getCommitDiff`, and `getGraph`
- `runAction` and `commit`
- `listBranches` and `runBranchAction`
- `listStashes` and `runStashAction`
- `listConflicts` and `resolveConflict`
- `listWorktrees` and `runWorktreeAction`
- `openSourceControl`, `openDiff`, `openGraph`, and `openHistory`

`openDiff` takes an optional `filePath`. Omitting it compares the active
file-backed editor tab through the same helper the command palette uses.

### Example

```ts
context.subscriptions.push(
  api.commands.registerCommand("example.compareActiveGitFile", () => {
    // The renderer host resolves the active file and opens the existing
    // compare modal. Extensions receive only an ok/message acknowledgement.
    return api.git.openDiff();
  }),
);

const status = await api.git.getStatus();
const diff = await api.git.getDiff({ filePath: "src/app.ts" });
await api.git.commit({ message: "chore: capture workspace state" });
```

### Request Flow

1. An extension calls a method on `api.git`.
2. `runtimeHost` attaches the originating renderer id through
   `AsyncLocalStorage` and calls the main Git host.
3. The main Git host validates paths, hashes, commit messages, and action
   payloads, then sends `git-api:request` to that renderer and waits for
   `git-api:result`.
4. `useGitApiHost` resolves the root and file paths against the active workspace
   root, checks trust, and reuses the existing `window.axon` Git bridge so all
   capability checks and Git execution stay in the main Git handlers.
5. Data calls return normalized result records. UI calls open the existing
   Source Control modal, diff modal, Git Graph tab, or History sidebar view and
   return `{ ok, message }`.

### Security and Behavior

- Every Git operation requires an open trusted workspace.
- Relative root and file paths resolve against the active workspace root and
  must stay inside an open workspace root; virtual paths and `..` segments are
  rejected.
- `runAction`, `commit`, branch, stash, conflict, and worktree operations still
  go through the main Git capability checks, so extensions cannot bypass
  repository boundary validation.
- UI opens reuse existing singleton surfaces instead of mounting renderer
  components or returning renderer handles.
- Native clone and worktree folder picker flows are not exposed in this API
  pass because they are interactive dialogs.

## Host-Owned Settings

### Contract

`@axon/settings-api` exports `SettingsRegistry`:

- `get` and `getDefaults`, with optional dotted `key` such as
  `editor.themeId`
- `set({ key, value })` and `update({ patch })`
- `reset({ key })` or `reset({ keys })`
- `preview({ patch })` and `clearPreview()`
- `onDidChange(listener)` with `(settings, changedKeys)`
- `open()` to open the existing Settings tab or window

Requests accept an optional `rootPath`: omitting it uses the active workspace
root (or global settings when no workspace is open), `null` reads or writes
global user settings, and a string selects an open workspace root.

### Example

```ts
const theme = await api.settings.get({ key: "editor.themeId" });

await api.settings.set({
  key: "editor.fontSize",
  value: 15,
});

await api.settings.update({
  patch: {
    editor: { themeId: "catppuccin-mocha" },
  },
});

await api.settings.preview({
  patch: {
    editor: { themeId: "catppuccin-mocha" },
  },
});
await api.settings.clearPreview();

context.subscriptions.push(
  api.settings.onDidChange((settings, changedKeys) => {
    void settings.editor.themeId;
    void changedKeys;
  }),
);

await api.settings.open();
```

### Request Flow

1. An extension calls a method on `api.settings`.
2. `runtimeHost` attaches the originating renderer id through
   `AsyncLocalStorage` and calls the main Settings host.
3. The main Settings host validates root paths, dotted keys, JSON-compatible
   values, reset key lists, and patch objects before sending
   `settings-api:request` to that renderer.
4. `useSettingsApiHost` resolves the root scope, validates keys against the
   current normalized settings, merges patches, and reuses the existing
   `window.axon` settings bridge and Settings command.
5. Saved changes are written through the main Settings handler, applied locally,
   and reported through `settings-api:event` with dotted `changedKeys`.
6. `preview` applies a draft through the existing `settings:preview` broadcast
   and `clearPreview` restores saved settings without touching disk.

### Security and Behavior

- Values and patches must be JSON-compatible; `NaN`, functions, non-finite
  numbers, invalid keys, unknown setting paths, and prototype-polluting keys
  are rejected before persistence.
- Workspace-scoped settings mutations require a trusted workspace.
- User settings saves still go through the main Settings handler that
  normalizes values, writes the user file, and broadcasts saved state to other
  editor windows.
- Extensions never receive settings file handles or `window.axon`; `open()`
  routes to the existing Settings tab or window instead of mounting UI.
- Change subscriptions are scoped to the renderer that registered them and are
  removed when the disposable is torn down or the extension deactivates.

## Host-Owned Tasks

### Contract

`@axon/tasks-api` exports `TasksRegistry`:

```ts
export interface TasksRegistry {
  list(request?: TasksListRequest): Promise<WorkspaceTask[]>;
  run(request: TaskRunRequest): Promise<TaskRunResult>;
  stop(request?: TaskStopRequest): Promise<TaskActionResult>;
  onOutput(listener: (event: TaskOutputEvent) => void): TasksDisposable;
  onFinished(listener: (event: TaskFinishedEvent) => void): TasksDisposable;
  openTaskRunner(): Promise<TaskActionResult>;
}
```

### Example

```ts
const tasks = await api.tasks.list();

const run = await api.tasks.run({ taskId: "npm:test" });

context.subscriptions.push(
  api.tasks.onOutput((event) => {
    void event.line;
  }),
);

await api.tasks.stop({ runId: run.runId });
await api.tasks.openTaskRunner();
```

### Request Flow

1. An extension calls a method on `api.tasks`.
2. `runtimeHost` attaches the originating renderer id through
   `AsyncLocalStorage` and calls the main Tasks host.
3. The main Tasks host validates root paths, task ids, and run ids before
   sending `tasks-api:request` to that renderer.
4. `useTasksApiHost` resolves the root against open workspace roots, enforces
   workspace trust, reuses `window.axon.listWorkspaceTasks`,
   `handleRunWorkspaceTask`, and the new `stopWorkspaceTask` bridge, and opens
   the existing Task Runner modal.
5. Task output and finish events flow from the existing preload event streams
   through `tasks-api:event` to listeners registered for that renderer.

### Security and Behavior

- Task operations require an open trusted workspace.
- Relative and explicit roots resolve against open workspace roots; virtual
  paths and `..` segments are rejected.
- Running tasks rechecks task discovery before spawn so stale extension state
  cannot execute a task that is no longer present.
- Single-task stops verify renderer ownership in `TaskManager`; omitting
  `runId` stops only tasks owned by the invoking renderer window.
- Extensions never receive child processes, renderer state, or `window.axon`,
  and `openTaskRunner()` mounts the existing Task Runner modal rather than
  extension-provided UI.
- Third-party task provider execution stays tied to the existing declarative
  `taskProviders` contribution until the isolated extension host owns provider
  commands.

## Host-Owned Testing

### Contract

`@axon/testing-api` exports `TestingRegistry`:

```ts
export interface TestingRegistry {
  discover(request?: { rootPath?: string }): Promise<TestDiscoveryResult>;
  run(request: TestRunRequest): Promise<TestRunResult>;
  stop(request?: TestStopRequest): Promise<TestStopResult>;
  onOutput(listener: (event: TestOutputEvent) => void): TestingDisposable;
  onFinished(listener: (event: TestFinishedEvent) => void): TestingDisposable;
  openTestExplorer(): Promise<TestingActionResult>;
}
```

### Example

```ts
const discovered = await api.testing.discover();

const run = await api.testing.run({
  providerId: discovered.providers[0].id,
  targetId: discovered.items[0]?.id ?? null,
});

context.subscriptions.push(
  api.testing.onFinished((event) => {
    void event.status;
  }),
);

await api.testing.stop({ runId: run.runId });
await api.testing.openTestExplorer();
```

### Request Flow

1. An extension calls a method on `api.testing`.
2. `runtimeHost` attaches the originating renderer id through
   `AsyncLocalStorage` and calls the main Testing host.
3. The main Testing host validates root paths, provider ids, target ids, and
   run ids before sending `testing-api:request` to that renderer.
4. `useTestingApiHost` resolves the root against open workspace roots, enforces
   workspace trust, reuses `window.axon.discoverTests`, `runTests`, and
   `stopTests`, opens the Test Explorer for runs and explicit opens, and reports
   normalized discovery, run, and stop results.
5. Test output and finish events flow from the existing preload event streams
   through `testing-api:event` to listeners registered for that renderer.

### Security and Behavior

- Testing operations require an open trusted workspace.
- Relative and explicit roots resolve against open workspace roots; virtual
  paths and `..` segments are rejected.
- Runs are performed by the existing `TestManager` discovery and command
  construction; extensions never name executable paths or arguments directly.
- Single-run stops verify renderer ownership in `TestManager`; omitting `runId`
  stops only test runs owned by the invoking renderer window.
- Extensions never receive child processes, renderer state, or `window.axon`,
  and `openTestExplorer()` mounts the existing Test Explorer modal rather than
  extension-provided UI.
- Third-party test provider execution stays outside this pass until the
  isolated extension host owns provider commands.

## Host-Owned Debugging

### Contract

`@axon/debug-api` exports `DebugRegistry`, which the extension API's `debug`
handle extends alongside `registerDebugProvider`:

```ts
export interface DebugRegistry {
  listAdapters(): Promise<DebuggerAdapterStatus[]>;
  start(request: DebugStartRequest): Promise<DebugSessionResult>;
  request(request: DebugRequest): Promise<DebugRequestResult>;
  stop(request: DebugStopRequest): Promise<DebugActionResult>;
  onEvent(listener: (event: DebugClientEvent) => void): DebugDisposable;
  openDebugger(): Promise<DebugActionResult>;
}
```

### Example

```ts
const adapters = await api.debug.listAdapters();

const started = await api.debug.start({
  adapterId: adapters[0].id,
  program: "src/index.ts",
  cwd: ".",
  args: [],
  breakpoints: [{ filePath: "src/index.ts", lineNumber: 12 }],
});

context.subscriptions.push(
  api.debug.onEvent((event) => {
    void event.type;
  }),
);

await api.debug.request({
  sessionId: started.snapshot.sessionId,
  command: "evaluate",
  arguments: { expression: "1 + 1" },
});

await api.debug.stop({ sessionId: started.snapshot.sessionId });
await api.debug.openDebugger();
```

### Request Flow

1. An extension calls a method on `api.debug`.
2. `runtimeHost` attaches the originating renderer id through
   `AsyncLocalStorage` and calls the main Debug host.
3. The main Debug host validates adapter ids, launch fields, breakpoints, session
   ids, DAP command names, and command argument objects before sending
   `debug-api:request` to that renderer.
4. `useDebugApiHost` resolves the root against open workspace roots, enforces
   workspace trust, resolves `program`, `cwd`, and breakpoint paths inside that
   root, reuses the existing debugger preload bridge, and opens the Debugger
   modal for starts and explicit opens.
5. Snapshot and close events flow from the existing `debugger:event` preload
   stream through `debug-api:event` to listeners registered for that renderer.

### Security and Behavior

- Debug operations require an open trusted workspace.
- Relative and explicit roots resolve against open workspace roots; virtual
  paths, `..` segments, and launch paths outside the selected root are rejected.
- Axon still chooses adapter executables; extensions only name a supported
  adapter id and workspace-contained program and working directory.
- DAP sessions track their originating renderer. Requests, snapshots, frame
  selection, and stops only touch sessions owned by that renderer, and window
  destruction closes its sessions.
- Extensions never receive child processes, adapter paths, renderer state, or
  `window.axon`, and `openDebugger()` mounts the existing Debugger modal rather
  than extension-provided UI.
- Adapter installation stays modal-only, and third-party debug adapter
  execution stays outside this pass until the isolated extension host owns it.

## Host-Owned Languages

### Contract

`@axon/languages-api` exports `LanguagesRegistry`:

```ts
export interface LanguagesRegistry {
  getServers(request?: LanguagesGetServersRequest): Promise<LanguageServerStatus[]>;
  start(request?: LanguagesStartRequest): Promise<LanguageServerLifecycleResult>;
  stop(request?: LanguagesStopRequest): Promise<LanguageServerLifecycleResult>;
  refreshDiagnostics(
    request?: LanguagesRefreshDiagnosticsRequest,
  ): Promise<LanguageServerDiagnosticsRefreshResult>;
  listTools(): Promise<LanguageToolStatus[]>;
  onDiagnostics(listener: (event: LanguageDiagnosticsEvent) => void): LanguagesDisposable;
  onLog(listener: (event: LanguageLogEvent) => void): LanguagesDisposable;
  openLanguageTools(): Promise<LanguagesActionResult>;
}
```

### Example

```ts
const servers = await api.languages.getServers({ languageId: "typescript" });

await api.languages.start({ languageId: "typescript" });
await api.languages.refreshDiagnostics();

const tools = await api.languages.listTools();

context.subscriptions.push(
  api.languages.onDiagnostics((event) => {
    void event.diagnostics.length;
  }),
);

await api.languages.stop();
await api.languages.openLanguageTools();
```

### Request Flow

1. An extension calls a method on `api.languages`.
2. `runtimeHost` attaches the originating renderer id through
   `AsyncLocalStorage` and calls the main Languages host.
3. The main Languages host validates root paths and language ids before sending
   `languages-api:request` to that renderer.
4. `useLanguagesApiHost` resolves the workspace root against open workspace
   roots, enforces workspace trust for workspace-scoped operations, reuses the
   existing LSP and language tool preload methods, maps diagnostics and log
   events to `rootPath`, and opens the Language Tools modal.
5. Diagnostics and LSP log events flow from the existing preload event streams
   through `languages-api:event` to listeners registered for that renderer.

### Security and Behavior

- Workspace-scoped language operations require an open trusted workspace.
- Relative and explicit roots resolve against open workspace roots; virtual
  paths and `..` segments are rejected.
- Language server commands and executables stay owned by Axon. Extensions only
  choose a root and optional language id, never server paths or request payloads.
- `listTools()` and `openLanguageTools()` are available without a workspace
  because they read global tool status or open existing UI without mutating
  workspace state.
- Completed tool installation, cancellation, and uninstall stay in the
  Language Tools modal, and editor-facing completion, hover, navigation,
  formatting, and rename requests are not exposed to extensions in this pass.
- Extensions never receive child processes, renderer state, or `window.axon`.

## Host-Owned Webviews

### Contract

`@axon/webview-api` exports `WebviewRegistry`:

```ts
export interface WebviewRegistry {
  open(): Promise<WebviewActionResult>;
}
```

### Example

```ts
const result = await api.webview.open();
if (!result.ok) {
  void result.message;
}
```

### Request Flow

1. An extension calls `api.webview.open()`.
2. The runtime capability pins the calling extension id and asks the main
   Webview host to open it for the invoking renderer window.
3. The main Webview host validates the extension id and sends
   `webview-api:request` to that renderer.
4. `useWebviewApiHost` checks the existing `getExtensionWebviewTarget` path so
   disabled extensions and packages without a `webview/` folder fail before a
   tab is created, then reuses `handleOpenExtensionWebview` to open or focus the
   existing extension webview tab.

### Security and Behavior

- Extensions can only open their own webview because the runtime capability pins
  the extension id instead of accepting one from extension code.
- Target URLs and access tokens stay inside the renderer webview host and are
  never returned to extension code.
- No workspace-trust gate is needed because opening a packaged webview tab does
  not read or mutate workspace state; the iframe keeps its existing sandbox and
  asset authorization checks.
- Extension webviews still run in the sandboxed iframe served by Axon's
  localhost webview server with traversal and token guards.
- Messaging, dynamic webview registration, reload or close controls, and
  extensions opening another extension's webview stay outside this pass.

## Host-Owned Storage

### Contract

`@axon/storage-api` exports `StorageRegistry`:

```ts
export interface StorageRegistry {
  get(request: StorageGetRequest): Promise<StorageGetResult>;
  set(request: StorageSetRequest): Promise<StorageActionResult>;
  delete(request: StorageDeleteRequest): Promise<StorageActionResult>;
  keys(request?: StorageKeysRequest): Promise<StorageKeysResult>;
  clear(request?: StorageClearRequest): Promise<StorageActionResult>;
}
```

### Example

```ts
await api.storage.set({
  key: "lastOpened",
  scope: "global",
  value: { file: "src/index.ts" },
});

const saved = await api.storage.get({ key: "lastOpened" });
if (saved.ok && saved.found) {
  void saved.value;
}

await api.storage.set({
  key: "buildProfile",
  scope: "workspace",
  value: { target: "debug" },
});

await api.storage.clear({ scope: "workspace" });
```

### Behavior

1. An extension calls `api.storage`; the capability pins the calling extension
   id and reads the authorized workspace path from the runtime invocation
   context.
2. Global data is stored in
   `userData/extension-storage/<extensionId>/storage.json`, matching
   `context.globalStoragePath`.
3. Workspace data is stored in
   `<workspace>/.axon/extension-storage/<extensionId>/storage.json`, matching
   `context.workspaceStoragePath` and using the workspace authorized for the
   extension command or activation.
4. `scope` defaults to `"global"`; workspace scope fails when no workspace is
   open for the invocation.

### Security and Behavior

- Keys are scoped to the calling extension and chosen scope, so one extension
  cannot read another extension's values.
- Extensions never supply filesystem paths; extension ids are sanitized and
  resolved files are checked to stay inside the storage root.
- Keys must be non-empty, 256 characters or fewer, and free of null characters.
- Values must be JSON-compatible, finite, non-circular, nested at most 100
  levels, and no larger than 1 MiB serialized.
- Storage documents use an entries array rather than a plain object so
  prototype-polluting keys such as `__proto__` are stored as ordinary strings.
- Writes use a serialized per-file queue and a sibling temp file rename so
  concurrent updates cannot be lost and crashes cannot leave partial JSON.
- Corrupt storage files are reported as errors and are not overwritten by `set`;
  `clear` can reset them.
- Change events, cross-extension sharing, direct filesystem access, and
  migrating existing `context.*StoragePath` usage stay outside this pass.

## Host-Owned Output

### Contract

`@axon/output-api` exports `OutputRegistry`:

```ts
export interface OutputRegistry {
  append(request: OutputAppendRequest): Promise<OutputActionResult>;
  get(request?: OutputGetRequest): Promise<OutputGetResult>;
  open(): Promise<OutputActionResult>;
}
```

### Example

```ts
await api.output.append({
  message: "Indexed 42 files.",
  level: "info",
});

const output = await api.output.get({ limit: 25 });
if (output.ok) {
  void output.entries.length;
}

await api.output.open();
```

### Request Flow

1. An extension calls a method on `api.output`.
2. The runtime capability pins the calling extension id and asks the main
   Output host to append, read, or open output for the invoking renderer.
3. The main Output host validates the extension id, message, level, and limit
   before sending `output-api:request` to that renderer.
4. `useOutputApiHost` appends through the existing output entry helper with the
   extension id as the source, returns a bounded copy of current entries for
   reads, and switches to the existing Output panel tab for opens.

### Security and Behavior

- `append` attributes every entry to the calling extension id; extensions
  cannot spoof built-in task, Git, settings, or workspace output sources.
- Messages must be non-empty and at most 10,000 characters; levels are `info`,
  `success`, `warning`, or `error` and default to `info`.
- `get` returns a chronological snapshot of the shared workbench output buffer,
  which already keeps only the latest 200 entries; `limit` must be an integer
  from 1 to 200.
- Output operations are UI-only and require no workspace-trust gate; `append`
  never steals focus or opens the panel automatically.
- Clearing output, custom channels or filters, and separate extension-owned
  output panels stay outside this pass; transient notifications use the
  dedicated Host-Owned Toasts API below.

## Host-Owned Toasts

### Contract

`@axon/toast-api` exports `ToastRegistry`:

```ts
export interface ToastRegistry {
  show(request: ToastShowRequest): Promise<ToastActionResult>;
  dismiss(request: ToastDismissRequest): Promise<ToastActionResult>;
}
```

### Example

```ts
const result = await api.toasts.show({
  id: "scan-complete",
  level: "success",
  title: "Indexed workspace",
  message: "Indexed 42 files.",
  image: { url: "https://example.com/thumb.png", alt: "Workspace preview" },
  action: {
    type: "openMarkdown",
    label: "View release notes",
    url: "https://raw.githubusercontent.com/axon-editor/axon/main/docs/EXTENSION_API.md",
    title: "Axon Extension API",
  },
});

if (result.ok) {
  await api.toasts.dismiss({ id: "scan-complete" });
}
```

### Request Flow

1. An extension calls `api.toasts.show` or `api.toasts.dismiss`.
2. The runtime capability pins the calling extension id and asks the main
   Toast host to operate for the invoking renderer.
3. The main Toast host validates the payload, scopes caller-provided ids by
   extension, and sends `toast-api:request` to that renderer.
4. `useToastApiHost` updates the renderer toast store and acknowledges the
   request. `ToastViewport` renders the bottom-right stack above the status bar.
5. Link actions open through the existing external-link guard. Markdown actions
   call `toast-api:openMarkdown`; main validates and fetches the HTTPS URL with
   timeout, redirect, and 1 MiB size limits, then opens the content in a
   Markdown preview tab through the extension preview host.

### Security and Behavior

- Toasts auto-dismiss after 4 seconds for `info`/`success` and 8 seconds for
  `warning`/`error` unless a custom `durationMs` is supplied. Hovering or
  focusing pauses the timer; clicking dismisses the toast.
- When an action is present, the toast body is a keyboard-activatable button
  that runs the action and dismisses. Action failures surface as an error toast.
  The separate close button always dismisses without running the action.
- Images use HTTPS URLs; link actions accept `http`, `https`, `mailto`, and
  `tel`; remote Markdown actions accept HTTPS URLs only.
- Extension-provided ids are scoped by extension id so they cannot collide with
  other extensions or internal Axon toasts. Updating an existing id replaces
  the toast in place and restarts its timer; the stack keeps the newest five.
- Output entries are not mirrored into toasts automatically. Custom toast
  components, persistent notifications, and extension-owned toast viewports
  stay outside this pass.
