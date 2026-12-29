<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Debug API

`@axon/debug-api` owns the contract for extension access to Axon's managed
debugger sessions. It is a separate API from `@axon/extension-api`; the
extension API exposes a `debug` capability typed by this package alongside the
existing debug provider registration surface.

Extensions can list managed debugger adapters, start and stop sessions, send
DAP requests to sessions owned by their renderer window, subscribe to snapshot
and close events, and open the existing Debugger modal.

Axon owns adapter executables, process spawning, trusted-workspace and root
containment checks, renderer-scoped session ownership, event routing, and the
Debugger modal. Extension adapter installation and third-party debug adapter
execution stay outside this pass until the isolated extension host owns them.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
