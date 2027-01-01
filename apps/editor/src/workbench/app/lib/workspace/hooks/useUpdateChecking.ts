/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, type Dispatch, type SetStateAction } from "react";
import { type OutputEntryLevel } from "../../../../../platform/panel/bottomPanel";
import {
    type UpdateInfo,
    type UpdateInstallState,
} from "../../../../../shared/core/updates";
import { showUpdateAvailableToast } from "@axon-editor/workbench/contrib/toasts/internal/updateToast";

type StateSetter<T> = Dispatch<SetStateAction<T>>;

interface UpdateCheckingOptions {
    appendOutput: (
        source: string,
        message: string,
        level?: OutputEntryLevel,
    ) => void;
    setUpdateInfo: StateSetter<UpdateInfo | null>;
    setUpdateInstallState: StateSetter<UpdateInstallState>;
}

export const useUpdateChecking = ({
    appendOutput,
    setUpdateInfo,
    setUpdateInstallState,
}: UpdateCheckingOptions) => {
    useEffect(() => {
        // Axon uses two update data streams on purpose:
        //
        // - checkForUpdates reads the public GitHub release so the UI can show the
        //   newest version and render release notes as markdown.
        // - onUpdateState mirrors electron-updater's packaged-app lifecycle so the
        //   modal can move from Update -> progress -> Restart without guessing.
        //
        // Keeping those separate lets dev builds still preview release notes while
        // packaged builds get the real download/install path.
        window.axon
            .checkForUpdates()
            .then((nextUpdateInfo) => {
                setUpdateInfo(nextUpdateInfo);
                if (nextUpdateInfo.updateAvailable) {
                    appendOutput(
                        "update",
                        `Axon ${nextUpdateInfo.latestVersion} is available.`,
                        "success",
                    );
                    // The toolbar and Update modal keep owning download and
                    // restart, while this toast adds a one-click release-notes
                    // preview shortcut.
                    showUpdateAvailableToast(nextUpdateInfo.latestVersion);
                }
            })
            .catch((err) => {
                console.error("failed to check for updates:", err);
            });

        window.axon
            .getUpdateInstallState()
            .then(setUpdateInstallState)
            .catch((err) => {
                // Dev launches can briefly race ahead of the main-process handlers if
                // the renderer is talking to an older compiled main bundle. In that
                // case I keep the UI on the idle state instead of turning a stale
                // bootstrap mismatch into a noisy console error that does not help the
                // user.
                if (
                    err instanceof Error &&
                    err.message.includes("No handler registered")
                ) {
                    setUpdateInstallState({ phase: "idle" });
                    return;
                }
                console.error("failed to load updater state:", err);
            });

        return window.axon.onUpdateState(setUpdateInstallState);
    }, [appendOutput, setUpdateInfo, setUpdateInstallState]);
};
