<!--
  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
  Licensed under the MIT License. See LICENSE in the project root for license information.
-->

# Axon Previews API

`@axon/previews-api` owns the contract for host-rendered previews. It is a
separate API from `@axon/extension-api`; the extension API only exposes a
`previews` capability typed by this package.

The API is request based:

- callers send serializable `PreviewOpenRequest` values
- Axon validates and routes the request to the originating renderer
- the renderer opens a host-owned preview tab and mounts the matching built-in
  preview component
- `open()` resolves only after the renderer confirms the tab mounted

Built-in kinds are `markdown`, `html`, `media`, `pdf`, and `binary`. Preview
renderers, styling, theme tokens, workspace capability checks, local asset
tickets, and the HTML preview server stay owned by Axon.

See [`../../docs/EXTENSION_API.md`](../../docs/EXTENSION_API.md) for the full
Axon API inventory and the preview request flow.
