<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Webview API

`@axon/webview-api` owns the contract for extension access to Axon's extension
webview tabs. It is a separate API from `@axon/extension-api`; the extension API
exposes a `webview` capability typed by this package.

Extensions can ask Axon to open their own packaged `webview/` folder as a tab in
the invoking editor window.

Axon owns extension lookup, localhost static serving, request authorization,
tab placement, and iframe sandboxing. Extensions never receive the target URL,
access token, or renderer handles, and they cannot open another extension's
webview. Messaging, dynamic webview registration, reload or close controls, and
third-party webview hosting stay outside this pass.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
