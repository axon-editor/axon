<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Agent API

`@axon/agent-api` owns the contract for extension access to Axon's host agent.
It is a separate API from `@axon/extension-api`; the extension API only exposes
an `agents` capability typed by this package.

Extensions can list and open host agents, send and cancel prompts, inspect
extension-scoped conversation metadata, register tools for the host agent, and
subscribe to events for runs they started.

Axon owns the chat UI, conversation persistence, streaming timeline, tool cards,
approval policy, model provider selection, and OpenCode integration. Extensions
send serializable values and never receive renderer components, provider
clients, or `window.axon`.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
