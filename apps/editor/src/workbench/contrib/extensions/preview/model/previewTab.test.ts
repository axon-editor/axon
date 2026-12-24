/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    createExtensionPreviewTabPath,
    getExtensionPreviewId,
    getExtensionPreviewTabLabel,
    getExtensionPreviewTitle,
    isExtensionPreviewTabPath,
} from "./previewTab";
import {
    clearExtensionPreviewRequest,
    getExtensionPreviewRequest,
    registerExtensionPreviewRequest,
} from "./previewRequests";

describe("extension preview tabs", () => {
    it("round-trips the preview id and title through the virtual tab path", () => {
        const tabPath = createExtensionPreviewTabPath(
            "preview:1",
            "Release: notes",
        );
        // Colons in both fields must survive encoding because the path parser uses
        // the first separator to split id from title.
        expect(isExtensionPreviewTabPath(tabPath)).toBe(true);
        expect(getExtensionPreviewId(tabPath)).toBe("preview:1");
        expect(getExtensionPreviewTitle(tabPath)).toBe("Release: notes");
    });

    it("derives stable labels from preview requests", () => {
        expect(
            getExtensionPreviewTabLabel({
                kind: "markdown",
                content: "# Notes",
                filePath: "/workspace/docs/notes.md",
            }),
        ).toBe("notes.md");
        expect(
            getExtensionPreviewTabLabel({
                kind: "markdown",
                content: "# Notes",
            }),
        ).toBe("Markdown preview");
        expect(
            getExtensionPreviewTabLabel({
                kind: "html",
                filePath: "/workspace/public/index.html",
            }),
        ).toBe("index.html preview");
        expect(
            getExtensionPreviewTabLabel({
                kind: "pdf",
                filePath: "/workspace/report.pdf",
                title: "Quarterly report",
            }),
        ).toBe("Quarterly report");
    });
});

describe("extension preview requests", () => {
    it("stores and clears in-memory preview payloads", () => {
        const request = {
            kind: "markdown" as const,
            content: "# Hosted preview",
        };
        // The host stores payloads separately from the tab path so large markdown
        // content never enters layout persistence.
        registerExtensionPreviewRequest("preview-1", request);
        expect(getExtensionPreviewRequest("preview-1")).toEqual(request);
        clearExtensionPreviewRequest("preview-1");
        expect(getExtensionPreviewRequest("preview-1")).toBeNull();
    });
});
