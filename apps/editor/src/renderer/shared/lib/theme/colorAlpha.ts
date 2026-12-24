/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Shared by the glass chrome and the terminal tint. Both take an alpha to a
// theme colour, and both have to respect an alpha the theme already authored:
// a surface that ships `#rrggbbaa` must not turn opaque once glass multiplies
// its own alpha in.
export function colorWithAlpha(color: string, alpha: number) {
    const normalizedColor = color?.trim() ?? "";
    const match = normalizedColor.match(
        /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i,
    );
    if (!match) return color;

    const [, red, green, blue, existingAlpha] = match;
    const baseAlpha = existingAlpha
        ? Number.parseInt(existingAlpha, 16) / 255
        : 1;
    const finalAlpha = Math.max(0, Math.min(1, alpha * baseAlpha));
    return `rgba(${Number.parseInt(red, 16)}, ${Number.parseInt(green, 16)}, ${Number.parseInt(blue, 16)}, ${finalAlpha})`;
}
