/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export const calloutMathFootnotesContent = `---
title: Markdown reference
tags: [axon, docs]
---

> [!WARNING]
> Check the invariant.

Inline $x^2$ and block math:

$$
x = \\frac{-b}{2a}
$$

A footnote.[^1]

[^1]: Footnote content.`;

export const wikiLinksCitationsContent = `---
references:
  axon2026:
    title: Axon Architecture
    author: Gorden
    year: 2026
    url: https://example.com/axon
---

Read [[Architecture Guide|the guide]] and [@axon2026].`;
