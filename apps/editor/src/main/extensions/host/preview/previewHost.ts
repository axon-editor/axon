/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type { PreviewOpenRequest, PreviewOpenResult } from "@axon/previews-api";
import type { ExtensionPreviewOpenEvent } from "../../../../shared/extensions/preview";
import { createRendererRequestHost } from "../bridge/rendererRequestHost";

const PREVIEW_OPEN_TIMEOUT_MS = 5000;
const PREVIEW_KINDS = new Set(["markdown", "html", "media", "pdf", "binary"]);

export interface ExtensionPreviewHostDependencies {
    sendToRenderer: (
        rendererId: number,
        event: ExtensionPreviewOpenEvent,
    ) => boolean;
}

type PreviewRequestValidation =
    | { ok: true; request: PreviewOpenRequest }
    | { ok: false; message: string };

// Preview requests arrive from extension code, so the host treats them as
// untrusted data. Validating here keeps malformed payloads out of the renderer
// and gives callers a useful error instead of a blank preview tab.
const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

const readOptionalString = (value: unknown) =>
    typeof value === "string" ? value : undefined;

const readOptionalFolderPath = (value: unknown) => {
    // Folder path is optional, but an explicit null matters because HTML preview
    // treats a missing workspace root differently from an empty folder value.
    if (typeof value === "string") return value;
    if (value === null) return null;
    return undefined;
};

const readOptionalTitle = (value: unknown) => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
};

export const normalizePreviewOpenRequest = (
    raw: unknown,
): PreviewRequestValidation => {
    if (!isRecord(raw) || typeof raw.kind !== "string") {
        return { ok: false, message: "A preview request must declare a kind." };
    }
    if (!PREVIEW_KINDS.has(raw.kind)) {
        return {
            ok: false,
            message: `Unsupported preview kind "${raw.kind}".`,
        };
    }

    const title = readOptionalTitle(raw.title);
    const folderPath = readOptionalFolderPath(raw.folderPath);

    if (raw.kind === "markdown") {
        if (typeof raw.content !== "string") {
            return {
                ok: false,
                message:
                    "A markdown preview request must include string content.",
            };
        }
        const filePath = readOptionalString(raw.filePath);
        if (filePath !== undefined && filePath.trim() === "") {
            return { ok: false, message: "Preview filePath cannot be empty." };
        }
        // Markdown content is preserved verbatim because trimming would change
        // indentation-sensitive code fences and nested lists.
        return {
            ok: true,
            request: {
                kind: "markdown",
                content: raw.content,
                filePath,
                folderPath,
                title,
            },
        };
    }

    if (typeof raw.filePath !== "string" || raw.filePath.trim() === "") {
        return {
            ok: false,
            message: `A ${raw.kind} preview request must include a filePath.`,
        };
    }

    return {
        ok: true,
        request: {
            kind: raw.kind as Exclude<PreviewOpenRequest["kind"], "markdown">,
            filePath: raw.filePath.trim(),
            folderPath,
            title,
        },
    };
};

const normalizePreviewOpenResult = (raw: unknown): PreviewOpenResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The preview host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? ""
              : "Preview failed.";
    const previewId = readOptionalString(raw.previewId);
    return { ok: raw.ok, message, previewId };
};

export interface ExtensionPreviewHost {
    open(
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<PreviewOpenResult>;
    handleResult(rendererId: number, payload: unknown): void;
}

export const createExtensionPreviewHost = (
    deps: ExtensionPreviewHostDependencies,
): ExtensionPreviewHost => {
    const bridge = createRendererRequestHost<
        PreviewOpenRequest,
        PreviewOpenResult
    >({
        timeoutMs: PREVIEW_OPEN_TIMEOUT_MS,
        timeoutMessage: "The preview host did not respond in time.",
        unavailableMessage: "No renderer window is available for previews.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizePreviewOpenResult,
        send: (rendererId, requestId, request) => {
            // requestId doubles as previewId because the renderer only needs one
            // correlation token for both the tab identity and the acknowledgement.
            return deps.sendToRenderer(rendererId, {
                requestId,
                previewId: requestId,
                request,
            });
        },
    });

    const open = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<PreviewOpenResult> => {
        const normalized = normalizePreviewOpenRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message };
        }
        return bridge.request(rendererId, normalized.request);
    };

    const handleResult = (rendererId: number, payload: unknown) => {
        // The preview result envelope already matches the shared bridge shape, so
        // renderer matching and result validation stay in one implementation.
        bridge.handleResult(rendererId, payload);
    };

    return { open, handleResult };
};

let configuredPreviewHost: ExtensionPreviewHost | null = null;

export const configureExtensionPreviewHost = (
    host: ExtensionPreviewHost | null,
) => {
    configuredPreviewHost = host;
};

export const getExtensionPreviewHost = () => configuredPreviewHost;
