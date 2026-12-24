/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

const WORKSPACE_TRUST_KEY = "axon:workspaceTrust";

const readWorkspaceTrust = (): Record<string, boolean> => {
    try {
        const parsed = JSON.parse(
            localStorage.getItem(WORKSPACE_TRUST_KEY) ?? "{}",
        ) as unknown;
        return typeof parsed === "object" && parsed !== null
            ? Object.fromEntries(
                  Object.entries(parsed).filter(
                      (entry): entry is [string, boolean] =>
                          typeof entry[0] === "string" &&
                          typeof entry[1] === "boolean",
                  ),
              )
            : {};
    } catch {
        return {};
    }
};

export const getWorkspaceTrustState = (path: string | null): boolean | null => {
    if (!path) return true;
    const trust = readWorkspaceTrust();
    return Object.prototype.hasOwnProperty.call(trust, path)
        ? trust[path]
        : null;
};

export const isWorkspaceTrusted = (path: string | null) => {
    if (!path) return true;
    return getWorkspaceTrustState(path) !== false;
};

export const setWorkspaceTrusted = (path: string, trusted: boolean) => {
    const trust = readWorkspaceTrust();
    trust[path] = trusted;
    localStorage.setItem(WORKSPACE_TRUST_KEY, JSON.stringify(trust));
};
