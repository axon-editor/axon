<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Toast API

`@axon/toast-api` owns the contract for extension access to Axon's shared
workbench toasts. It is a separate API from `@axon/extension-api`; the extension
API exposes a `toasts` capability typed by this package.

Extensions can show validated transient notifications with a level, optional
title and message, an optional right-side HTTPS image, and one click action.
Actions can open an external link or ask Axon's main process to fetch a remote
HTTPS Markdown document and open it in a Markdown preview tab.

Axon owns toast storage, timing, hover/focus pause, click dismissal, rendering,
input validation, action routing, remote Markdown fetching limits, and the
preview tab. Custom toast components, persistent notifications, and stacking
outside the shared workbench viewport stay outside this pass.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
