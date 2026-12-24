/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { statSync } from "node:fs";
import path from "node:path";
import { BrowserWindow } from "electron";

export interface CliOpenQueueDependencies {
    hasMainWindow: () => boolean;
    authorizeWorkspaceFolder: (rendererId: number, folderPath: string) => void;
    sendToRenderer: (
        channel: string,
        payload?: unknown,
        targetWindow?: BrowserWindow,
    ) => void;
    createManagedWindow: (options: {
        restoreSession: boolean;
        cliOpenFolderPath: string;
        cliOpenFilePath: string | null;
    }) => void;
}

export const createCliOpenQueue = ({
    hasMainWindow,
    authorizeWorkspaceFolder,
    sendToRenderer,
    createManagedWindow,
}: CliOpenQueueDependencies) => {
    const pendingCliOpenFolders = new Map<number, string>();
    const pendingCliOpenFiles = new Map<number, string>();
    const cliReadyRenderers = new Set<number>();
    let startupCliOpenFolderPath: string | null = null;
    let startupCliOpenFilePath: string | null = null;

    // deliverPendingCliOpenFolder is the best-effort push side of `axon .`.
    // macOS can deliver open-file before React has subscribed to IPC, so this
    // send is deliberately not the only delivery path. The renderer also pulls
    // the pending value through `app:consumeCliOpenFolder` after mount, which
    // closes the startup race while keeping already-open windows responsive.
    const deliverPendingCliOpenFolder = (rendererId: number) => {
        if (!cliReadyRenderers.has(rendererId)) return;
        const folderPath = pendingCliOpenFolders.get(rendererId);
        if (!folderPath) return;

        const targetWindow = BrowserWindow.getAllWindows().find(
            (window) =>
                !window.isDestroyed() && window.webContents.id === rendererId,
        );
        if (!targetWindow || targetWindow.webContents.isDestroyed()) return;

        authorizeWorkspaceFolder(rendererId, folderPath);
        sendToRenderer("cli:open-folder", folderPath, targetWindow);
    };

    // consumePendingCliOpenFolder is the reliable pull side of `axon .`. It
    // clears the queued path only when the renderer explicitly asks for it, so
    // a folder request cannot disappear just because Electron loaded before
    // React effects were registered.
    const consumePendingCliOpenFolder = (rendererId: number) => {
        const folderPath = pendingCliOpenFolders.get(rendererId) ?? null;
        pendingCliOpenFolders.delete(rendererId);
        return folderPath;
    };

    const deliverPendingCliOpenFile = (rendererId: number) => {
        if (!cliReadyRenderers.has(rendererId)) return;
        const filePath = pendingCliOpenFiles.get(rendererId);
        if (!filePath) return;

        const targetWindow = BrowserWindow.getAllWindows().find(
            (window) =>
                !window.isDestroyed() && window.webContents.id === rendererId,
        );
        if (!targetWindow || targetWindow.webContents.isDestroyed()) return;

        sendToRenderer("cli:open-file", filePath, targetWindow);
    };

    const consumePendingCliOpenFile = (rendererId: number) => {
        const filePath = pendingCliOpenFiles.get(rendererId) ?? null;
        pendingCliOpenFiles.delete(rendererId);
        return filePath;
    };

    const queueCliOpenTarget = (
        folderPath: string | null,
        filePath: string | null,
    ) => {
        const resolvedFile = filePath ? path.resolve(filePath) : null;
        const resolvedFolder = folderPath
            ? path.resolve(folderPath)
            : resolvedFile
              ? path.dirname(resolvedFile)
              : null;
        if (!resolvedFolder) return;

        // Before appMain creates its first editor window, the only BrowserWindow
        // is the reusable boot splash. Keep the request for that window instead
        // of creating a second editor beside it. Every later request receives its
        // own managed window and renderer-specific queue entry.
        if (!hasMainWindow()) {
            startupCliOpenFolderPath = resolvedFolder;
            startupCliOpenFilePath = resolvedFile;
            return;
        }

        createManagedWindow({
            restoreSession: false,
            cliOpenFolderPath: resolvedFolder,
            cliOpenFilePath: resolvedFile,
        });
    };

    const queueCliOpenFolder = (filePath: string) => {
        queueCliOpenTarget(path.resolve(filePath), null);
    };

    // Native open-file events and the CLI can point at either a workspace
    // folder or a specific file. A file request opens its parent folder as the
    // workspace and then asks the renderer to load that file as a tab.
    const queueCliOpenPath = (filePath: string) => {
        const resolvedPath = path.resolve(filePath);
        let isFile = false;
        try {
            isFile = statSync(resolvedPath).isFile();
        } catch {
            isFile = false;
        }
        if (isFile) {
            queueCliOpenTarget(path.dirname(resolvedPath), resolvedPath);
            return;
        }
        queueCliOpenFolder(resolvedPath);
    };

    return {
        registerRendererTargets: (
            rendererId: number,
            folderPath: string | null | undefined,
            filePath: string | null | undefined,
        ) => {
            if (folderPath) {
                pendingCliOpenFolders.set(rendererId, folderPath);
            }
            if (filePath) {
                pendingCliOpenFiles.set(rendererId, filePath);
            }
        },
        markRendererReady: (rendererId: number) => {
            cliReadyRenderers.add(rendererId);
            deliverPendingCliOpenFolder(rendererId);
            deliverPendingCliOpenFile(rendererId);
        },
        releaseRenderer: (rendererId: number) => {
            pendingCliOpenFolders.delete(rendererId);
            pendingCliOpenFiles.delete(rendererId);
            cliReadyRenderers.delete(rendererId);
        },
        consumeStartupTarget: () => {
            const folderPath = startupCliOpenFolderPath;
            const filePath = startupCliOpenFilePath;
            startupCliOpenFolderPath = null;
            startupCliOpenFilePath = null;
            return { folderPath, filePath };
        },
        consumePendingCliOpenFolder,
        consumePendingCliOpenFile,
        queueCliOpenTarget,
        queueCliOpenPath,
    };
};
