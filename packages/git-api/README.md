<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Git API

`@axon/git-api` owns the contract for extension access to Axon's Git status,
diffs, history, graph, branches, stashes, conflicts, worktrees, actions, and
host-owned Git surfaces. It is a separate API from `@axon/extension-api`; the
extension API only exposes a `git` capability typed by this package.

Extensions can query repository state and history, run stage, unstage, discard,
commit, branch, stash, conflict, and worktree operations, and open the existing
Source Control modal, diff modal, Git Graph tab, and History sidebar view.

Axon owns workspace trust checks, repository discovery, Git execution, renderer
routing, and UI state. Extensions send serializable values and never receive
process handles, renderer state, or `window.axon`.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and host flow.
