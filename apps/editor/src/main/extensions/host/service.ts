/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type ExtensionActionResult,
    type ExtensionCommandExecutionResult,
} from "@axon/extension-api";
import {
    readDisabledExtensionIds,
    writeDisabledExtensionIds,
} from "./state/enablement";
import { getExtensionMarketplaceState } from "./marketplace/marketplace";
import { installExtensionPackage } from "./marketplace/install";
import {
    getExtensionState,
    invalidateExtensionStateCache,
    refreshExtensionStateFromExistingState,
} from "./state/state";
import {
    activateExtensionsForEvent,
    clearExtensionActivationRecords,
    markExtensionActivationActive,
    markExtensionActivationFailed,
} from "./runtime/activation/activationStore";
import {
    activateRuntimeExtension,
    deactivateRuntimeExtension,
    executeRuntimeCommand,
} from "./runtime/host/runtimeHost";
import fs from "fs";
import path from "path";
import { getUserExtensionsPath } from "../paths";
import { type ExtensionAssetTicketRegistry } from "./assets/extensionAssetTickets";

// README candidates in preference order, matched case-insensitively by
// extension authors. The cap keeps a pathological README from pushing a
// multi-megabyte string across IPC.
const README_CANDIDATES = [
    "README.md",
    "readme.md",
    "README.markdown",
    "readme.markdown",
    "README.txt",
    "readme.txt",
] as const;
const MAX_README_BYTES = 256 * 1024;
// Screenshots are the common case, but an author may inline a short video or a
// large GIF. The cap stops one oversized asset from being pulled into the
// privileged renderer origin.
const MAX_README_ASSET_BYTES = 12 * 1024 * 1024;

// Injected by the app bootstrap because the same registry backs the
// axon://extension protocol route. Kept module-scoped so the exported service
// singleton stays a singleton.
let assetTickets: ExtensionAssetTicketRegistry | null = null;

export function configureExtensionAssetTickets(
    registry: ExtensionAssetTicketRegistry,
) {
    assetTickets = registry;
}

export class ExtensionHostService {
    getState(folderPath?: string | null) {
        return getExtensionState(folderPath);
    }

    getMarketplaceState() {
        return getExtensionMarketplaceState();
    }

    async getReadme(extensionId: string) {
        const state = await this.getState();
        const extension = state.extensions.find(
            (candidate) => candidate.id === extensionId,
        );

        if (!extension) {
            return {
                ok: false,
                message: `${extensionId} is not installed.`,
                readme: null,
            };
        }

        for (const name of README_CANDIDATES) {
            const candidatePath = path.resolve(extension.path, name);
            const relativePath = path.relative(extension.path, candidatePath);
            if (
                relativePath === "" ||
                relativePath.startsWith("..") ||
                path.isAbsolute(relativePath)
            ) {
                continue;
            }

            let buffer: Buffer;
            try {
                buffer = fs.readFileSync(candidatePath);
            } catch {
                continue;
            }
            if (buffer.byteLength > MAX_README_BYTES) continue;

            const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
            if (text.trim().length === 0) continue;

            return { ok: true, message: "", readme: text };
        }

        return { ok: true, message: "", readme: null };
    }

    install(extensionId: string, folderPath?: string | null) {
        return installExtensionPackage(extensionId, folderPath);
    }

    // Mints axon://extension URLs for package files referenced by renderer
    // surfaces such as README images and icon theme SVGs. The renderer sends
    // package-relative paths and gets back a ticket only for files that exist.
    //
    // Path containment is checked here rather than in the ticket registry: a
    // manifest or markdown file may point anywhere ("../../secrets"), and only
    // the host knows which folder belongs to the requested extension.
    async getAssetUrls(
        rendererId: number,
        extensionId: string,
        relativePaths: string[],
    ) {
        const urls: Record<string, string> = {};
        const state = await this.getState();
        const extension = state.extensions.find(
            (candidate) => candidate.id === extensionId,
        );

        if (!extension || !Array.isArray(relativePaths) || !assetTickets) {
            return {
                ok: false,
                message: `${extensionId} is not installed.`,
                urls,
            };
        }

        for (const requested of relativePaths) {
            if (typeof requested !== "string" || requested.length === 0)
                continue;
            const candidatePath = path.resolve(extension.path, requested);
            const relativePath = path.relative(extension.path, candidatePath);
            if (
                relativePath === "" ||
                relativePath.startsWith("..") ||
                path.isAbsolute(relativePath)
            ) {
                continue;
            }

            let stats: fs.Stats;
            try {
                stats = fs.statSync(candidatePath);
            } catch {
                continue;
            }
            if (!stats.isFile() || stats.size > MAX_README_ASSET_BYTES)
                continue;

            urls[requested] = assetTickets.issue(rendererId, candidatePath);
        }

        return { ok: true, message: "", urls };
    }

    // README rendering predates icon themes and still calls this name. Keeping
    // the wrapper preserves that IPC contract while sharing the same guarded
    // asset resolution path.
    getReadmeAssetUrls(
        rendererId: number,
        extensionId: string,
        relativePaths: string[],
    ) {
        return this.getAssetUrls(rendererId, extensionId, relativePaths);
    }

    async uninstall(
        extensionId: string,
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> {
        const state = await this.getState(folderPath);
        const extension = state.extensions.find(
            (candidate) => candidate.id === extensionId,
        );

        if (!extension) {
            return {
                ok: false,
                message: `${extensionId} is not installed.`,
                state,
            };
        }

        if (extension.builtin || extension.source !== "user") {
            return {
                ok: false,
                message: `Only user-installed extensions can be removed.`,
                state,
            };
        }

        // Never delete anything outside the user extensions root, even if a
        // corrupted state record points a user extension id at another directory.
        const userExtensionsPath = getUserExtensionsPath();
        const relativePath = path.relative(userExtensionsPath, extension.path);
        if (
            relativePath === "" ||
            relativePath.startsWith("..") ||
            path.isAbsolute(relativePath)
        ) {
            return {
                ok: false,
                message: `Refusing to remove ${extensionId} outside the user extensions folder.`,
                state,
            };
        }

        clearExtensionActivationRecords(extensionId);
        await deactivateRuntimeExtension(extensionId);
        fs.rmSync(extension.path, { recursive: true, force: true });
        invalidateExtensionStateCache();

        return {
            ok: true,
            message: `Uninstalled ${extension.name}.`,
            state: await this.getState(folderPath),
        };
    }

    async reload(folderPath?: string | null): Promise<ExtensionActionResult> {
        invalidateExtensionStateCache();
        return {
            ok: true,
            message: "Reloaded extensions.",
            state: await this.getState(folderPath),
        };
    }

    async activate(
        event: string,
        folderPath?: string | null,
        rendererId: number | null = null,
    ): Promise<ExtensionActionResult> {
        const state = await this.getState(folderPath);
        const activated = activateExtensionsForEvent(state.extensions, event);
        const runtimeErrors: string[] = [];

        for (const record of activated) {
            const extension = state.extensions.find(
                (candidate) => candidate.id === record.extensionId,
            );
            if (!extension) continue;
            try {
                // Activation is triggered by one renderer request, so pass that window
                // through to the runtime host for preview calls made during activate.
                await activateRuntimeExtension(
                    extension,
                    folderPath,
                    rendererId,
                );
                markExtensionActivationActive(extension.id);
            } catch (err) {
                const message =
                    err instanceof Error ? err.message : "activation failed";
                markExtensionActivationFailed(extension.id, message);
                runtimeErrors.push(`${extension.name}: ${message}`);
            }
        }

        return {
            ok: runtimeErrors.length === 0,
            message:
                runtimeErrors.length > 0
                    ? runtimeErrors.join("\n")
                    : activated.length > 0
                      ? `Activated ${activated.length} extension${activated.length === 1 ? "" : "s"} for ${event}.`
                      : `No extensions activated for ${event}.`,
            state: refreshExtensionStateFromExistingState(state, folderPath),
        };
    }

    async executeCommand(
        commandId: string,
        args: unknown[],
        folderPath?: string | null,
        rendererId: number | null = null,
    ): Promise<ExtensionCommandExecutionResult> {
        try {
            const activation = await this.activate(
                `onCommand:${commandId}`,
                folderPath,
                rendererId,
            );
            if (!activation.ok) {
                return {
                    ok: false,
                    message: activation.message,
                    state: activation.state,
                };
            }

            const result = await executeRuntimeCommand(
                commandId,
                args,
                rendererId,
                folderPath ?? null,
            );
            return {
                ok: true,
                message: `Executed ${commandId}.`,
                result,
                state: refreshExtensionStateFromExistingState(
                    activation.state,
                    folderPath,
                ),
            };
        } catch (err) {
            return {
                ok: false,
                message:
                    err instanceof Error
                        ? err.message
                        : `Failed to execute ${commandId}.`,
                state: await this.getState(folderPath),
            };
        }
    }

    async setEnabled(
        extensionId: string,
        enabled: boolean,
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> {
        const disabled = new Set(await readDisabledExtensionIds());
        if (enabled) {
            disabled.delete(extensionId);
        } else {
            disabled.add(extensionId);
            clearExtensionActivationRecords(extensionId);
            await deactivateRuntimeExtension(extensionId);
        }

        writeDisabledExtensionIds(Array.from(disabled));
        invalidateExtensionStateCache();
        return {
            ok: true,
            message: `${enabled ? "Enabled" : "Disabled"} ${extensionId}.`,
            state: await this.getState(folderPath),
        };
    }
}

export const extensionHostService = new ExtensionHostService();
