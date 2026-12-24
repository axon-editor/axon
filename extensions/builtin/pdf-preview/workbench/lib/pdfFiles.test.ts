/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { getPdfFileName, isPdfFile } from "./pdfFiles";

describe("isPdfFile", () => {
    it("accepts PDFs with any casing and path separator", () => {
        expect(isPdfFile("/repo/spec.pdf")).toBe(true);
        expect(isPdfFile("C:\\repo\\SPEC.PDF")).toBe(true);
        expect(isPdfFile("release.notes.Pdf")).toBe(true);
    });

    it("rejects non-PDF and extensionless names", () => {
        expect(isPdfFile("/repo/spec.pdf.txt")).toBe(false);
        expect(isPdfFile("/repo/pdf")).toBe(false);
        expect(isPdfFile("/repo/.pdf")).toBe(false);
        expect(isPdfFile("/repo/notes.md")).toBe(false);
    });
});

describe("getPdfFileName", () => {
    it("returns the final path segment", () => {
        expect(getPdfFileName("/repo/docs/spec.pdf")).toBe("spec.pdf");
        expect(getPdfFileName("C:\\repo\\docs\\spec.pdf")).toBe("spec.pdf");
    });
});
