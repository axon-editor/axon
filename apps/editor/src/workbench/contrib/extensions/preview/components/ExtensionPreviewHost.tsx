/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { lazy, Suspense } from "react";
import MarkdownPreview from "@axon-builtin-markdown/MarkdownPreview";
import HtmlPreview from "@axon-builtin-html-preview/HtmlPreview";
import MediaPreview from "@axon-builtin-media-preview/MediaPreview";
import BinaryFilePreview from "@axon-builtin-media-preview/BinaryFilePreview";
import { getExtensionPreviewRequest } from "../model/previewRequests";

// PDF.js is heavy and only needed when an extension opens a PDF preview, so it
// stays lazy just like the normal editor tab route.
const PdfPreview = lazy(() => import("@axon-builtin-pdf-preview/PdfPreview"));

interface ExtensionPreviewHostProps {
    previewId: string;
}

const MissingPreview = () => {
    // The preview payload is intentionally not persisted. After reload the tab
    // can still exist in a saved layout, so show a clear state instead of a blank
    // pane or a stale document.
    return (
        <div className="flex h-full items-center justify-center bg-[var(--axon-editor-background)] p-6 text-center text-[12px] text-[var(--axon-editor-foreground)] opacity-55">
            This preview is no longer available. Reopen it from the extension.
        </div>
    );
};

const LoadingPdfPreview = () => {
    return (
        <div className="flex h-full items-center justify-center bg-[var(--axon-editor-background)] text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
            Loading PDF...
        </div>
    );
};

const ExtensionPreviewHost = ({ previewId }: ExtensionPreviewHostProps) => {
    const request = getExtensionPreviewRequest(previewId);
    if (!request) return <MissingPreview />;

    // Every branch renders an Axon-owned built-in preview. Extensions only send
    // serializable requests, so renderer state, IPC access, and theme tokens stay
    // under host control instead of being bundled into third-party packages.
    switch (request.kind) {
        case "markdown":
            return (
                <MarkdownPreview
                    content={request.content}
                    filePath={
                        request.filePath ?? `extension-preview-${previewId}.md`
                    }
                    folderPath={request.folderPath ?? null}
                />
            );
        case "html":
            return (
                <HtmlPreview
                    filePath={request.filePath}
                    folderPath={request.folderPath ?? null}
                />
            );
        case "media":
            return <MediaPreview filePath={request.filePath} />;
        case "pdf":
            return (
                <Suspense fallback={<LoadingPdfPreview />}>
                    <PdfPreview filePath={request.filePath} />
                </Suspense>
            );
        case "binary":
            return <BinaryFilePreview filePath={request.filePath} />;
    }
};

export default ExtensionPreviewHost;
