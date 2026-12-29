/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Output API contract. Extensions append validated log entries to Axon's
// shared Output panel, read a bounded snapshot of current entries, and open the
// existing panel. Axon owns entry storage, the 200-entry buffer, source
// attribution, and the panel UI. This package stays separate from the extension
// lifecycle contract so output ownership lives with its own API.

export type OutputLevel = "info" | "success" | "warning" | "error";

export interface OutputEntry {
    id: number;
    time: string;
    level: OutputLevel;
    source: string;
    message: string;
}

export interface OutputAppendRequest {
    message: string;
    level?: OutputLevel;
}

export interface OutputGetRequest {
    limit?: number;
}

export interface OutputActionResult {
    ok: boolean;
    message: string;
}

export interface OutputGetResult {
    ok: boolean;
    message: string;
    entries: OutputEntry[];
}

export interface OutputRegistry {
    // Append pins the source to the calling extension id. The shared output
    // buffer keeps only the latest entries and get reads a bounded copy of it.
    append(request: OutputAppendRequest): Promise<OutputActionResult>;
    get(request?: OutputGetRequest): Promise<OutputGetResult>;
    open(): Promise<OutputActionResult>;
}
