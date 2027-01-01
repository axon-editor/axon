/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useState } from "react";
import { type AxonSettings } from "../../../../shared/core/settings";
import {
    type VimEditorStatus,
    type VimMode,
} from "../../../../shared/editor/vim/vimMode";

type SaveSettings = (
    nextSettings: AxonSettings,
    options?: { announce?: boolean },
) => void | Promise<unknown>;

export const useVimWorkbenchState = (
    settings: AxonSettings,
    saveSettings: SaveSettings,
) => {
    const [vimStatus, setVimStatus] = useState<VimEditorStatus | null>(null);

    const handleVimModeChange = useCallback(
        (filePath: string, mode: VimMode) => {
            setVimStatus({ filePath, mode });
        },
        [],
    );

    const handleSetVimKeybindings = useCallback(
        (enabled: boolean) => {
            void saveSettings(
                {
                    ...settings,
                    editor: {
                        ...settings.editor,
                        vimModeEnabled: enabled,
                    },
                },
                { announce: false },
            );
        },
        [saveSettings, settings],
    );

    return {
        vimStatus,
        handleVimModeChange,
        handleSetVimKeybindings,
    };
};
