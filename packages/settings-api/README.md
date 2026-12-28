<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Settings API

`@axon/settings-api` owns the contract for extension access to Axon settings. It
is a separate API from `@axon/extension-api`; the extension API only exposes a
`settings` capability typed by this package.

Extensions can read effective settings and defaults by dotted key, update or
reset settings with validated patches, preview unsaved drafts in live editor
surfaces, clear previews, subscribe to saved setting changes, and open the
existing Settings tab or window.

Axon owns validation, persistence, live preview broadcasts, workspace root
checks, and the Settings UI. Extensions send serializable values and never
receive settings file handles, renderer state, or `window.axon`.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
