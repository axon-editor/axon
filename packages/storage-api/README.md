<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Storage API

`@axon/storage-api` owns the contract for extension key-value storage. It is a
separate API from `@axon/extension-api`; the extension API exposes a `storage`
capability typed by this package.

Extensions can get, set, delete, list, and clear JSON-compatible values in two
scopes: `global` data that persists across projects, and `workspace` data tied
to the current authorized workspace.

Axon owns storage file locations, extension isolation, key and value
validation, JSON persistence, and atomic serialized writes. Extensions never
receive filesystem paths or choose where a value is stored. Change events,
cross-extension sharing, and arbitrary filesystem access stay outside this
pass.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
