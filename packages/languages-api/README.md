<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Languages API

`@axon/languages-api` owns the contract for extension access to Axon's language
server lifecycle and managed language tool status. It is a separate API from
`@axon/extension-api`; the extension API exposes a `languages` capability typed
by this package.

Extensions can query language server status, start and stop workspace language
servers, refresh diagnostics, list managed language tool statuses, subscribe to
diagnostics and LSP log events, and open the existing Language Tools modal.

Axon owns server executables, process lifecycle, trusted-workspace and root
containment checks, renderer-scoped event routing, managed tool installation,
and the Language Tools modal. Editor-facing completion, hover, navigation,
formatting, and rename requests are not exposed here; managed tool installation
and third-party language server registration stay outside this pass.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
