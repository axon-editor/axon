/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

const EXTERNAL_HANDLER_PROTOCOLS = new Set([
    "http:",
    "https:",
    "mailto:",
    "tel:",
]);

const parseUrl = (value: string) => {
    try {
        return new URL(value);
    } catch {
        // Callers pass untrusted links from extension payloads, Markdown, and
        // window navigation events, so malformed URLs fail closed.
        return null;
    }
};

export const isHttpsUrl = (value: string) => {
    const url = parseUrl(value);
    return url !== null && url.protocol === "https:";
};

export const isExternalHandlerUrl = (value: string) => {
    const url = parseUrl(value);
    return url !== null && EXTERNAL_HANDLER_PROTOCOLS.has(url.protocol);
};
