<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Output API

`@axon/output-api` owns the contract for extension access to Axon's shared Output
panel. It is a separate API from `@axon/extension-api`; the extension API exposes
an `output` capability typed by this package.

Extensions can append validated log entries with the extension id as the
source, read a bounded snapshot of the current output entries, and open the
existing Output panel.

Axon owns entry storage, the 200-entry buffer, message and level validation,
source attribution, panel state, and the Output UI. Clearing output, custom
channels or filters, notifications/toasts, and separate extension-owned output
panels stay outside this pass.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
