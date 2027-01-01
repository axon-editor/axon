<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Runtime Extension API

This example exercises the typed `@axon/extension-api` runtime contract:

- command registration and command-to-command execution;
- host-owned markdown preview requests through `api.previews.open`, typed by
  `@axon/previews-api`;
- host-routed tab operations through `api.tabs.openFile`, typed by
  `@axon/tabs-api`;
- host-managed terminal sessions through `api.terminals`, typed by
  `@axon/terminal-api`;
- host agent prompts and registered extension tools through `api.agents`, typed
  by `@axon/agent-api`;
- host-routed workspace roots, file reads and writes, content search, and file
  change subscriptions through `api.workspace`, typed by `@axon/workspace-api`;
- host-owned Git status queries and active-file diff opening through `api.git`,
  typed by `@axon/git-api`;
- host-routed settings reads, updates, and Settings UI opening through
  `api.settings`, typed by `@axon/settings-api`;
- host-owned task listing, task runs, and Task Runner opening through
  `api.tasks`, typed by `@axon/tasks-api`;
- host-owned test discovery, test runs, and Test Explorer opening through
  `api.testing`, typed by `@axon/testing-api`;
- host-owned debug adapter listing, session starts, and Debugger modal opening
  through `api.debug`, typed by `@axon/debug-api`;
- host-owned language server status, lifecycle actions, diagnostics refresh,
  tool listing, and Language Tools opening through `api.languages`, typed by
  `@axon/languages-api`;
- opening the extension's own packaged webview tab through `api.webview`, typed
  by `@axon/webview-api`;
- global and workspace key-value persistence through `api.storage`, typed by
  `@axon/storage-api`;
- appending output entries, reading bounded snapshots, and opening the Output
  panel through `api.output`, typed by `@axon/output-api`;
- showing and dismissing validated workbench toasts with a Markdown preview
  action through `api.toasts`, typed by `@axon/toast-api`;
- terminal profile registration and debug configuration resolution;
- cancellable workspace indexing registration;
- lifecycle cleanup through `context.subscriptions`.

Build the shared API first, then type-check or compile the example:

```bash
npm run build:extension-api
npx tsc -p examples/extensions/runtime-api/tsconfig.json --noEmit
npx tsc -p examples/extensions/runtime-api/tsconfig.json
```

The compiled `dist/extension.js` matches the manifest's `main` entry. Do not
install this folder as a user or workspace extension yet: Axon deliberately
rejects executable third-party modules until the isolated extension-host
process is complete. Trusted built-ins use this same API contract today.
