<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Testing API

`@axon/testing-api` owns the contract for extension access to Axon's test
discovery and runner. It is a separate API from `@axon/extension-api`; the
extension API only exposes a `testing` capability typed by this package.

Extensions can discover test providers and targets, start provider or target
runs, stop one run or all renderer-owned runs, subscribe to output and finish
events, and open the existing Test Explorer modal.

Axon owns workspace trust checks, approved-root containment, test discovery,
command construction, process tree termination, event routing, and the Test
Explorer UI. Extensions send serializable values and never receive child
processes, renderer state, or `window.axon`.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
