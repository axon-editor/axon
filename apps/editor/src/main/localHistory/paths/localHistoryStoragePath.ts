/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getAxonStateDirectory } from "../../app/stateDirectory";

export function localHistoryDatabasePath(folderPath: string) {
    const normalized = path.resolve(folderPath);
    const slug =
        path
            .basename(normalized)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 48) || "workspace";
    const hash = createHash("sha256")
        .update(normalized)
        .digest("hex")
        .slice(0, 16);
    const directory = path.join(
        getAxonStateDirectory(),
        "local-history",
        "workspaces",
        `${slug}-${hash}`,
    );
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    fs.chmodSync(directory, 0o700);
    return path.join(directory, "history.sqlite");
}
