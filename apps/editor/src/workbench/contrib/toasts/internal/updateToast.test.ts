/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { beforeEach, describe, expect, it } from "vitest";
import { clearToasts, getToastSnapshot } from "../state/toastStore";
import {
    getReleaseNotesMarkdownUrl,
    showUpdateAvailableToast,
} from "./updateToast";

beforeEach(() => {
    clearToasts();
});

describe("updateToast", () => {
    it("builds the tagged release notes raw Markdown URL", () => {
        expect(getReleaseNotesMarkdownUrl("v4.7.0")).toBe(
            "https://raw.githubusercontent.com/axon-editor/axon/v4.7.0/docs/releases/v4.7.0.md",
        );
        expect(getReleaseNotesMarkdownUrl(" 4.7.0 ")).toBe(
            "https://raw.githubusercontent.com/axon-editor/axon/v4.7.0/docs/releases/v4.7.0.md",
        );
    });

    it("shows a deduped update toast that opens release notes", () => {
        showUpdateAvailableToast("v4.7.0");
        showUpdateAvailableToast("v4.7.0");

        expect(getToastSnapshot()).toMatchObject([
            {
                id: "internal:update-available",
                level: "info",
                title: "Update available",
                message: "Axon 4.7.0 is available.",
                action: {
                    type: "openMarkdown",
                    label: "View release notes",
                    url: "https://raw.githubusercontent.com/axon-editor/axon/v4.7.0/docs/releases/v4.7.0.md",
                    title: "Axon 4.7.0 release notes",
                },
                revision: 2,
            },
        ]);
    });

    it("ignores an empty version", () => {
        showUpdateAvailableToast("   ");
        expect(getToastSnapshot()).toEqual([]);
    });
});
