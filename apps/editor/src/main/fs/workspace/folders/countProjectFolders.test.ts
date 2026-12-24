/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "fs/promises";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { countProjectFolders } from "./countProjectFolders";

describe("countProjectFolders", () => {
    it("counts nested workspace folders while excluding generated directories", async () => {
        const root = await fs.mkdtemp(
            path.join(os.tmpdir(), "axon-folder-count-"),
        );
        await fs.mkdir(path.join(root, "src", "components"), {
            recursive: true,
        });
        await fs.mkdir(path.join(root, "node_modules", "ignored"), {
            recursive: true,
        });

        await expect(countProjectFolders(root)).resolves.toBe(2);
        await fs.rm(root, { recursive: true, force: true });
    });
});
