/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "fs/promises";
import path from "path";
import { shouldSkipProjectFilePath } from "../projectFiles";

const DIRECTORY_READ_CONCURRENCY = 32;

export async function countProjectFolders(rootPath: string) {
    const pending = [path.resolve(rootPath)];
    let folderCount = 0;

    while (pending.length > 0) {
        const directories = pending.splice(-DIRECTORY_READ_CONCURRENCY);
        const directoryEntries = await Promise.all(
            directories.map(async (directory) => {
                if (shouldSkipProjectFilePath(directory, rootPath)) return null;
                try {
                    return {
                        directory,
                        entries: await fs.readdir(directory, {
                            withFileTypes: true,
                        }),
                    };
                } catch {
                    return null;
                }
            }),
        );

        for (const result of directoryEntries) {
            if (!result) continue;
            for (const entry of result.entries) {
                if (!entry.isDirectory()) continue;
                const childPath = path.join(result.directory, entry.name);
                if (shouldSkipProjectFilePath(childPath, rootPath)) continue;
                folderCount += 1;
                pending.push(childPath);
            }
        }
    }

    return folderCount;
}
