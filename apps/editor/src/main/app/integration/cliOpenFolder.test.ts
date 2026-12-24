/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import path from "node:path";
import { describe, expect, it } from "vitest";
import {
    findCliOpenFileArgument,
    findCliOpenFolderArgument,
} from "./cliOpenFolder";

describe("CLI open-folder argument parsing", () => {
    it("reads the explicit folder flag", () => {
        const folder = path.resolve("/workspace/axon");
        expect(
            findCliOpenFolderArgument(["Axon", "--axon-open-folder", folder]),
        ).toBe(folder);
    });

    it("reads the inline folder flag", () => {
        const folder = path.resolve("/workspace/axon docs");
        expect(
            findCliOpenFolderArgument(["Axon", `--axon-open-folder=${folder}`]),
        ).toBe(folder);
    });

    it("supports a legacy absolute positional folder", () => {
        const folder = path.resolve("/workspace/legacy");
        expect(findCliOpenFolderArgument(["Axon", folder])).toBe(folder);
    });

    it("does not treat Electron switches as folders", () => {
        expect(
            findCliOpenFolderArgument([
                "Axon",
                "--inspect=9229",
                "axon://callback",
            ]),
        ).toBeNull();
    });

    it("reads an explicit PDF file flag without confusing it for a folder", () => {
        const file = path.resolve("/workspace/docs/spec.pdf");
        expect(
            findCliOpenFileArgument(["Axon", "--axon-open-file", file]),
        ).toBe(file);
        expect(
            findCliOpenFileArgument(["Axon", `--axon-open-file=${file}`]),
        ).toBe(file);
        expect(
            findCliOpenFolderArgument(["Axon", "--axon-open-file", file]),
        ).toBeNull();
    });

    it("keeps the explicit folder when both file and folder flags arrive", () => {
        const folder = path.resolve("/workspace");
        const file = path.resolve("/workspace/docs/spec.pdf");
        const argv = [
            "Axon",
            "--axon-open-folder",
            folder,
            "--axon-open-file",
            file,
        ];
        expect(findCliOpenFolderArgument(argv)).toBe(folder);
        expect(findCliOpenFileArgument(argv)).toBe(file);
    });
});
