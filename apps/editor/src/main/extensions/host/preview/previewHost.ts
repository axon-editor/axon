/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
  PreviewOpenRequest,
  PreviewOpenResult,
} from "@axon/previews-api";
import type {
  ExtensionPreviewOpenEvent,
  ExtensionPreviewOpenResultMessage,
} from "../../../../shared/extensions/preview";

const PREVIEW_OPEN_TIMEOUT_MS = 5000;
const PREVIEW_KINDS = new Set([
  "markdown",
  "html",
  "media",
  "pdf",
  "binary",
]);

interface PendingPreviewRequest {
  rendererId: number;
  resolve: (result: PreviewOpenResult) => void;
  timer: ReturnType<typeof setTimeout>;
}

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
        message: "A markdown preview request must include string content.",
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
    return { ok: false, message: "The preview host returned an invalid result." };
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
  open(rendererId: number | null, rawRequest: unknown): Promise<PreviewOpenResult>;
  handleResult(rendererId: number, payload: unknown): void;
}

export const createExtensionPreviewHost = (
  deps: ExtensionPreviewHostDependencies,
): ExtensionPreviewHost => {
  const pending = new Map<string, PendingPreviewRequest>();

  const finish = (requestId: string, result: PreviewOpenResult) => {
    const request = pending.get(requestId);
    if (!request) return;
    // Clear the timeout before resolving so a late timer cannot fire after the
    // renderer already reported the real outcome.
    clearTimeout(request.timer);
    pending.delete(requestId);
    request.resolve(result);
  };

  const open = async (
    rendererId: number | null,
    rawRequest: unknown,
  ): Promise<PreviewOpenResult> => {
    const normalized = normalizePreviewOpenRequest(rawRequest);
    if (!normalized.ok) {
      return { ok: false, message: normalized.message };
    }
    if (rendererId === null) {
      return {
        ok: false,
        message: "No renderer window is available for previews.",
      };
    }

    const previewId = randomUUID();
    const requestId = previewId;
    const resultPromise = new Promise<PreviewOpenResult>((resolve) => {
      // The renderer has to mount the preview tab before this resolves, so a
      // missing or untrusted window surfaces as a failed call instead of a
      // silent success after the IPC send.
      const timer = setTimeout(() => {
        pending.delete(requestId);
        resolve({
          ok: false,
          message: "The preview host did not respond in time.",
        });
      }, PREVIEW_OPEN_TIMEOUT_MS);
      pending.set(requestId, { rendererId, resolve, timer });
    });

    const sent = deps.sendToRenderer(rendererId, {
      requestId,
      previewId,
      request: normalized.request,
    });
    if (!sent) {
      // The pending entry exists before send so a synchronous failure still
      // resolves the same promise path as a renderer rejection.
      finish(requestId, {
        ok: false,
        message: "No renderer window is available for previews.",
      });
    }

    return resultPromise;
  };

  const handleResult = (rendererId: number, payload: unknown) => {
    if (!isRecord(payload) || typeof payload.requestId !== "string") return;
    const request = pending.get(payload.requestId);
    // A result from another window must not resolve this request. Window ids
    // are part of the routing contract even though preview ids are random.
    if (!request || request.rendererId !== rendererId) return;

    const resultMessage = payload as Partial<ExtensionPreviewOpenResultMessage>;
    finish(payload.requestId, normalizePreviewOpenResult(resultMessage.result));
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
