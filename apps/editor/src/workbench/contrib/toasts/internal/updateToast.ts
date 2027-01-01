/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { showToast } from "../state/toastStore";

const RELEASE_NOTES_RAW_ROOT =
    "https://raw.githubusercontent.com/axon-editor/axon";
const UPDATE_AVAILABLE_TOAST_ID = "internal:update-available";

const normalizeReleaseVersion = (version: string) =>
    version.trim().replace(/^v/i, "");

export const getReleaseNotesMarkdownUrl = (version: string) => {
    const normalizedVersion = normalizeReleaseVersion(version);
    const encodedVersion = encodeURIComponent(normalizedVersion);
    // Release assets publish docs/releases/v<version>.md from the tag, so the
    // raw file at that tag is the canonical Markdown even when the GitHub API
    // body is truncated or formatted differently.
    return `${RELEASE_NOTES_RAW_ROOT}/v${encodedVersion}/docs/releases/v${encodedVersion}.md`;
};

export const showUpdateAvailableToast = (version: string) => {
    const normalizedVersion = normalizeReleaseVersion(version);
    if (!normalizedVersion) return;
    // A stable internal id dedupes repeated update checks into one toast
    // instead of stacking duplicate release-note shortcuts.
    showToast({
        id: UPDATE_AVAILABLE_TOAST_ID,
        level: "info",
        title: "Update available",
        message: `Axon ${normalizedVersion} is available.`,
        action: {
            type: "openMarkdown",
            label: "View release notes",
            url: getReleaseNotesMarkdownUrl(normalizedVersion),
            title: `Axon ${normalizedVersion} release notes`,
        },
    });
};
