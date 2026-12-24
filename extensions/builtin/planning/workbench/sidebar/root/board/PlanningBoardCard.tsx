/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { GripVertical } from "lucide-react";
import type { PlanningDocument } from "@axon-editor/shared/planning/planning";
import {
    documentPreview,
    KIND_STYLES,
    kindIcon,
} from "../shared/planningPresentation";

interface Props {
    document: PlanningDocument;
    selected: boolean;
    onSelect: (document: PlanningDocument) => void;
    onOpen: (document: PlanningDocument) => void;
}

export default function PlanningBoardCard({
    document,
    selected,
    onSelect,
    onOpen,
}: Props) {
    const Icon = kindIcon(document.kind);
    return (
        <button
            type="button"
            onClick={() => onSelect(document)}
            onDoubleClick={() => onOpen(document)}
            className={`group w-full rounded-md border bg-[var(--axon-solid-popup-background,var(--axon-panel-background))] p-2.5 text-left shadow-sm transition-[border-color,box-shadow] hover:border-[var(--axon-panel-border)] hover:shadow-md ${selected ? "border-[var(--axon-syntax-function)]" : "border-transparent"}`}
        >
            <div className="flex items-start gap-2">
                <GripVertical
                    size={12}
                    className="mt-0.5 shrink-0 opacity-20 group-hover:opacity-45"
                />
                <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                        <Icon
                            size={11}
                            className={KIND_STYLES[document.kind]}
                        />
                        <span className="truncate text-[11px] font-medium">
                            {document.title}
                        </span>
                    </span>
                    <span className="mt-2 block line-clamp-3 text-[10px] leading-4 opacity-50">
                        {documentPreview(document.content)}
                    </span>
                </span>
            </div>
        </button>
    );
}
