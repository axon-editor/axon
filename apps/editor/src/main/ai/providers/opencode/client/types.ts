/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// These types mirror only the OpenCode v2 fields Axon consumes. The full API is
// much larger, and importing its generated schema would make Axon brittle to
// every internal rename. Unknown fields stay ignored.
export interface OpenCodeModel {
    id: string;
    modelID?: string;
    providerID: string;
    type?: string;
    name?: string;
    status?: string;
    enabled?: boolean;
    capabilities?: {
        tools?: boolean;
        input?: string[];
        output?: string[];
    };
}

export interface OpenCodeModelResponse {
    location?: { directory: string };
    data: OpenCodeModel[];
}

export interface OpenCodeProvider {
    id: string;
    name: string;
    activation?: string;
}

export interface OpenCodeProviderResponse {
    data: OpenCodeProvider[];
}

export interface OpenCodeSessionModel {
    id: string;
    providerID: string;
    variant?: string;
}

export interface OpenCodeSession {
    id: string;
    model?: OpenCodeSessionModel;
    location?: { directory: string };
}

export interface OpenCodeSessionResponse {
    data: OpenCodeSession;
}

export interface OpenCodePermissionRequest {
    id: string;
    sessionID: string;
    action: string;
    resources: string[];
    save?: string[];
    metadata?: Record<string, unknown>;
    source?: {
        type: "tool";
        messageID: string;
        id: string;
    };
    message?: string;
}

export type OpenCodePermissionDecision = "once" | "always" | "reject";

export interface OpenCodeQuestionOption {
    label: string;
    description?: string;
}

export interface OpenCodeQuestionPrompt {
    header?: string;
    question: string;
    options?: OpenCodeQuestionOption[];
    multiple?: boolean;
    custom?: boolean;
}

export interface OpenCodeQuestionRequest {
    requestID?: string;
    id?: string;
    sessionID: string;
    questions: OpenCodeQuestionPrompt[];
    // Newer OpenCode servers deliver questions as forms. Keeping the raw field
    // definitions lets Axon map labeled answers back to exact form values and
    // reply through the form endpoint.
    fields?: OpenCodeFormField[];
}

export type OpenCodeFormValue = string | number | boolean | string[];

export interface OpenCodeFormOption {
    value: string;
    label: string;
    description?: string;
}

export interface OpenCodeFormField {
    key: string;
    type: string;
    title?: string;
    description?: string;
    required?: boolean;
    custom?: boolean;
    options?: OpenCodeFormOption[];
}

export interface OpenCodeFormInfo {
    id: string;
    sessionID: string;
    title?: string;
    metadata?: Record<string, unknown>;
    fields: OpenCodeFormField[];
}

export interface OpenCodeShellInfo {
    id: string;
    status?: string;
    command?: string;
    cwd?: string;
}

export interface OpenCodeToolContent {
    type?: string;
    text?: string;
}

// Only the fields the sidebar shows are mirrored from the experimental
// context endpoint. The server sends per-bucket detail that would already be
// stale by the time the footer paints it.
export interface OpenCodeContextUsageResponse {
    data: OpenCodeContextUsage;
}

export interface OpenCodeContextUsage {
    estimatedTotal?: number;
    compacted?: boolean;
    compactionCount?: number;
    window?: {
        measured?: number;
        limit?: number;
        compactionTrigger?: number;
    };
    prompt?: {
        source?: string;
    };
}

export interface OpenCodeBackgroundJob {
    id: string;
    kind?: string;
    status?: string;
}

export interface OpenCodeBackgroundJobResponse {
    data: OpenCodeBackgroundJob[];
}

export interface OpenCodeEvent {
    id?: string;
    created?: number;
    type: string;
    data?: Record<string, unknown>;
    location?: { directory: string };
}
