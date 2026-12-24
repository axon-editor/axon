/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { PreviewOpenRequest, PreviewOpenResult } from "@axon/previews-api";

export type { PreviewOpenRequest, PreviewOpenResult };

export interface ExtensionPreviewOpenEvent {
    requestId: string;
    previewId: string;
    request: PreviewOpenRequest;
}

export interface ExtensionPreviewOpenResultMessage {
    requestId: string;
    result: PreviewOpenResult;
}
