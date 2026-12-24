/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { isGeneratedDirectoryName } from "./generatedDirectories";

describe("generated workspace directories", () => {
    it("ignores dependency and build output trees", () => {
        expect(isGeneratedDirectoryName("Pods")).toBe(true);
        expect(isGeneratedDirectoryName("node_modules")).toBe(true);
        expect(isGeneratedDirectoryName(".expo")).toBe(true);
        expect(isGeneratedDirectoryName("deriveddata")).toBe(true);
    });

    it("keeps normal source folders visible", () => {
        expect(isGeneratedDirectoryName("src")).toBe(false);
        expect(isGeneratedDirectoryName("components")).toBe(false);
        expect(isGeneratedDirectoryName("ios")).toBe(false);
    });
});
