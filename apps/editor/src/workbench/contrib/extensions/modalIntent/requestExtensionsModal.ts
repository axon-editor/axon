/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export interface ExtensionsModalIntent {
    tab?: "installed" | "downloads";
    query?: string;
}

// The Settings window and the Appearance row open the same extensions modal
// through different surfaces (settings action broadcast vs workbench callback).
// A one-shot intent lets the opener preselect the Downloads tab and icon theme
// search without threading modal state through every workbench layer.
let pendingIntent: ExtensionsModalIntent | null = null;

/**
 * Stores the preset consumed the next time the extensions modal mounts. The
 * last caller wins because only one modal instance can be open at a time.
 */
export const requestExtensionsModal = (intent: ExtensionsModalIntent) => {
    pendingIntent = intent;
};

/**
 * Reads and clears the pending preset synchronously during modal mount. It is
 * one-shot so closing and reopening the modal through the normal Extensions
 * command starts from the default Installed tab instead of reusing the preset.
 */
export const consumeExtensionsModalIntent = () => {
    const intent = pendingIntent;
    pendingIntent = null;
    return intent;
};
