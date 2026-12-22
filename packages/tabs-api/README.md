<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Tabs API

`@axon/tabs-api` owns the contract for editor tab operations. It is a separate
API from `@axon/extension-api`; the extension API only exposes a `tabs`
capability typed by this package.

Extensions send paths and optional navigation positions. Axon resolves relative
paths against the workspace root, enforces workspace trust, owns dirty-tab close
handling, and mutates the editor layout in the renderer that invoked the
operation.

Operations:

- `openFile({ path, line?, column? })` opens or focuses a file tab
- `close({ path })` closes the matching tab with existing dirty-tab handling
- `reveal(path)` focuses an already open tab
- `list()` returns serialized metadata for open tabs
- `getActive()` returns the active tab metadata or `null`

Virtual tabs are reported through metadata and can be revealed or closed, but
extensions cannot invent arbitrary virtual tab paths.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
