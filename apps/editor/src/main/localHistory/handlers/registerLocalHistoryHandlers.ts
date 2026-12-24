/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import path from "node:path";
import { ipcMain } from "electron";
import { LocalHistoryDatabase } from "../store/localHistoryDatabase";
import type { WorkspaceCapabilityRegistry } from "../../security/workspaceCapabilities";

export function registerLocalHistoryHandlers(
    workspaceCapabilities: WorkspaceCapabilityRegistry,
) {
    const database = new LocalHistoryDatabase();
    const authorizeFile = (
        rendererId: number,
        folderPath: unknown,
        filePath: unknown,
    ) => {
        if (typeof folderPath !== "string" || !folderPath.trim()) {
            throw new Error("A workspace is required for Local History.");
        }
        if (typeof filePath !== "string" || !filePath.trim()) {
            throw new Error("A file is required for Local History.");
        }
        const root = workspaceCapabilities.assertRoot(rendererId, folderPath);
        const resolvedFile = path.resolve(filePath);
        const relative = path.relative(root, resolvedFile);
        if (relative.startsWith("..") || path.isAbsolute(relative)) {
            throw new Error("Local History file must belong to the workspace.");
        }
        return { root, filePath: resolvedFile };
    };

    ipcMain.handle(
        "localHistory:create",
        (event, folderPath: unknown, filePath: unknown, content: unknown) => {
            if (typeof content !== "string")
                throw new Error("Invalid Local History content.");
            const authorized = authorizeFile(
                event.sender.id,
                folderPath,
                filePath,
            );
            return database.create(
                authorized.root,
                authorized.filePath,
                content,
            );
        },
    );
    ipcMain.handle(
        "localHistory:list",
        (event, folderPath: unknown, filePath: unknown) => {
            const authorized = authorizeFile(
                event.sender.id,
                folderPath,
                filePath,
            );
            return database.list(authorized.root, authorized.filePath);
        },
    );
    ipcMain.handle(
        "localHistory:get",
        (event, folderPath: unknown, filePath: unknown, id: unknown) => {
            if (typeof id !== "string")
                throw new Error("Invalid Local History snapshot id.");
            const authorized = authorizeFile(
                event.sender.id,
                folderPath,
                filePath,
            );
            return database.get(authorized.root, authorized.filePath, id);
        },
    );
}
