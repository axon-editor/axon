<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Workspace API

`@axon/workspace-api` owns the contract for extension access to Axon's workspace
files, search, roots, index, and file-change watchers. It is a separate API from
`@axon/extension-api`; the extension API only exposes a `workspace` capability
typed by this package.

Extensions can inspect open workspace roots, read directories and text files,
write text files, search workspace contents, read the cached workspace metadata
index, and subscribe to file changes for the renderer that invoked them.

Axon owns workspace trust checks, approved-root containment, renderer routing,
file watching, index caching, and path resolution. Extensions send serializable
values and never receive filesystem handles, renderer state, or `window.axon`.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
