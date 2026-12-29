<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Tasks API

`@axon/tasks-api` owns the contract for extension access to Axon's workspace task
runner. It is a separate API from `@axon/extension-api`; the extension API only
exposes a `tasks` capability typed by this package.

Extensions can list detected workspace tasks, start a task, stop one run or all
tasks owned by the renderer, subscribe to output and finish events, and open the
existing Task Runner modal.

Axon owns workspace trust checks, approved-root containment, task discovery,
command construction, child process lifecycle, Output panel routing, and the
Task Runner UI. Extensions send serializable values and never receive child
processes, renderer state, or `window.axon`.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
