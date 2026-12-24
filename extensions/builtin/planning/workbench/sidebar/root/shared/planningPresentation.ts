/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    Boxes,
    CheckCircle2,
    FileText,
    Lightbulb,
    type LucideIcon,
} from "lucide-react";
import { type PlanningDocumentKind } from "@axon-editor/shared/planning/planning";

export const DOCUMENT_KINDS: PlanningDocumentKind[] = [
    "architecture",
    "decision",
    "task",
    "note",
];

export const KIND_LABELS: Record<PlanningDocumentKind, string> = {
    architecture: "Architecture",
    decision: "Decisions",
    task: "Tasks",
    note: "Notes",
};

export const KIND_STYLES: Record<PlanningDocumentKind, string> = {
    architecture: "text-[var(--axon-syntax-type)]",
    decision: "text-[var(--axon-syntax-function)]",
    task: "text-[var(--axon-syntax-keyword)]",
    note: "text-[var(--axon-syntax-string)]",
};

export function kindIcon(kind: PlanningDocumentKind): LucideIcon {
    if (kind === "architecture") return Boxes;
    if (kind === "decision") return Lightbulb;
    if (kind === "task") return CheckCircle2;
    return FileText;
}

export function documentPreview(content: string) {
    return (
        content
            .split("\n")
            .map((line) => line.replace(/^#+\s*/, "").trim())
            .find(Boolean) || "No details added yet"
    );
}
