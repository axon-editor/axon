<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Terminal API

`@axon/terminal-api` owns the contract for extension terminal profiles and
host-managed terminal sessions. It is a separate API from
`@axon/extension-api`; the extension API only exposes a `terminals` capability
typed by this package.

Extensions send serializable profile and session requests. Axon owns the
terminal workbench, xterm rendering, PTY host, websocket transport, workspace
path checks, and process lifecycle.

Operations:

- `registerTerminalProfile(profileId, provider)` registers a dynamic profile
- `createSession({ profileId?, cwd?, env? })` opens a host-owned terminal tab
- `sendInput(sessionId, data)` writes input to a session
- `resize(sessionId, cols, rows)` sends terminal dimensions
- `killSession(sessionId)` terminates a session and closes its tab
- `listSessions()` returns sessions owned by the calling extension
- `onData(listener)` receives live output from owned sessions
- `onExit(listener)` receives exit notifications from owned sessions

Sessions are scoped to the extension that created them. An extension cannot
read, write, resize, or terminate another extension's sessions or the user's
own terminal tabs.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
