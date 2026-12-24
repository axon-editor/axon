/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// OpenCode v2 wraps failures in a structured error object while older servers
// send a plain string. Reading both shapes keeps provider details visible
// instead of falling back to a generic error card whenever the payload changes.
export const openCodeErrorMessage = (
    data: Record<string, unknown>,
    fallback: string,
): string => {
    const error = data.error;
    if (typeof error === "string" && error) return error;
    if (error && typeof error === "object" && "message" in error) {
        const message = (error as { message?: unknown }).message;
        if (typeof message === "string" && message) return message;
    }
    if (typeof data.message === "string" && data.message) {
        return data.message;
    }
    return fallback;
};
