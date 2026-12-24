/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { formatWithBundledPrettier } from "./formatting";

const tempDirectories: string[] = [];

const createWorkspace = (config: Record<string, unknown>) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "axon-prettier-"));
    tempDirectories.push(directory);
    fs.writeFileSync(
        path.join(directory, ".prettierrc.json"),
        JSON.stringify(config),
    );
    const filePath = path.join(directory, "sample.ts");
    fs.writeFileSync(filePath, "");
    return filePath;
};

const createRequest = (filePath: string) => ({
    folderPath: path.dirname(filePath),
    filePath,
    languageId: "typescript",
    content: "function run() {\n return 1;\n}\n",
    tabSize: 2,
    insertSpaces: true,
});

afterEach(() => {
    for (const directory of tempDirectories.splice(0)) {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

describe("bundled Prettier formatting", () => {
    it("keeps editor indentation when project Prettier indentation is off", async () => {
        const filePath = createWorkspace({ tabWidth: 4 });
        const result = await formatWithBundledPrettier(createRequest(filePath));

        expect(result?.edits[0]?.newText).toBe(
            "function run() {\n  return 1;\n}\n",
        );
    });

    it("uses project Prettier tab width when enabled", async () => {
        const filePath = createWorkspace({ tabWidth: 4 });
        const result = await formatWithBundledPrettier(
            createRequest(filePath),
            {
                prettierIndentationEnabled: true,
            },
        );

        expect(result?.edits[0]?.newText).toBe(
            "function run() {\n    return 1;\n}\n",
        );
    });

    it("uses project useTabs when enabled and falls back for missing keys", async () => {
        const tabsFile = createWorkspace({ tabWidth: 4, useTabs: true });
        const tabsResult = await formatWithBundledPrettier(
            createRequest(tabsFile),
            { prettierIndentationEnabled: true },
        );
        expect(tabsResult?.edits[0]?.newText).toBe(
            "function run() {\n\treturn 1;\n}\n",
        );

        const fallbackFile = createWorkspace({ printWidth: 120 });
        const fallbackResult = await formatWithBundledPrettier(
            { ...createRequest(fallbackFile), tabSize: 3 },
            { prettierIndentationEnabled: true },
        );
        expect(fallbackResult?.edits[0]?.newText).toBe(
            "function run() {\n   return 1;\n}\n",
        );
    });
});
