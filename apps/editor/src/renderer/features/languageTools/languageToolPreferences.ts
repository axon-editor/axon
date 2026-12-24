/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ManagedLanguageToolId } from "../../../shared/editor/language/tools/languageTools";

const DISMISSED_STORAGE_PREFIX = "axon.languageTools.dismissed.";

export function isManagedLanguageToolPromptDisabled(id: ManagedLanguageToolId) {
    return (
        window.localStorage.getItem(`${DISMISSED_STORAGE_PREFIX}${id}`) ===
        "true"
    );
}

export function disableManagedLanguageToolPrompt(id: ManagedLanguageToolId) {
    window.localStorage.setItem(`${DISMISSED_STORAGE_PREFIX}${id}`, "true");
}

export function enableManagedLanguageToolPrompt(id: ManagedLanguageToolId) {
    window.localStorage.removeItem(`${DISMISSED_STORAGE_PREFIX}${id}`);
}
