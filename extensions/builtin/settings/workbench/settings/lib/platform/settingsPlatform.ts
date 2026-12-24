/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type CustomFont } from "@axon-editor/shared/core/settings";
import {
    type LanguageServerLifecycleResult,
    type LanguageServerStatus,
} from "@axon-editor/shared/editor/language/lsp/lsp";

export function importSettingsFont(): Promise<CustomFont | null> {
    return window.axon.importFont();
}

export function selectSettingsBackgroundImage(): Promise<string | null> {
    return window.axon.selectEditorBackgroundImage();
}

export function selectSettingsPythonVirtualEnv(folderPath: string | null) {
    return window.axon.selectPythonVirtualEnv(folderPath);
}

export function getSettingsPythonWorkspaceEnvironment(
    folderPath: string | null,
    activeLanguageId: string,
) {
    return window.axon.getPythonWorkspaceEnvironment(
        folderPath,
        activeLanguageId,
    );
}

export function getSettingsLanguageServerStatus(
    folderPath: string,
): Promise<LanguageServerStatus[]> {
    return window.axon.getLanguageServerStatus(folderPath);
}

export function startSettingsLanguageServers(
    folderPath: string,
): Promise<LanguageServerLifecycleResult> {
    return window.axon.startLanguageServers(folderPath);
}

export function stopSettingsLanguageServers(
    folderPath: string,
): Promise<LanguageServerLifecycleResult> {
    return window.axon.stopLanguageServers(folderPath);
}
