/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { MessageSquareText, Plus, Search } from "lucide-react";
import type { PlanningDocument } from "@axon-editor/shared/planning/planning";
import {
    documentPreview,
    KIND_LABELS,
    KIND_STYLES,
    kindIcon,
} from "../shared/planningPresentation";

interface Props {
    documents: PlanningDocument[];
    onCreate: () => void;
    onOpen: (document: PlanningDocument) => void;
}

export default function PlanningConversationHome({
    documents,
    onCreate,
    onOpen,
}: Props) {
    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--axon-sidebar-border)] px-3">
                <div className="flex items-center gap-2">
                    <MessageSquareText
                        size={14}
                        className="text-[var(--axon-syntax-function)]"
                    />
                    <span className="text-[12px] font-medium">Planning</span>
                </div>
                <button
                    type="button"
                    onClick={onCreate}
                    aria-label="Start planning conversation"
                    className="rounded p-1.5 opacity-60 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                >
                    <Plus size={14} />
                </button>
            </div>

            <div className="border-b border-[var(--axon-sidebar-border)] px-3 py-3">
                <div className="flex items-center gap-2 rounded-md border border-[var(--axon-panel-border)] px-2 py-1.5 text-[10px] opacity-55">
                    <Search size={12} />
                    <span>Search planning conversations</span>
                </div>
            </div>

            <div className="flex items-center justify-between px-3 pb-2 pt-4">
                <span className="text-[10px] uppercase tracking-[0.12em] opacity-40">
                    Conversations
                </span>
                <span className="text-[10px] opacity-35">
                    {documents.length}
                </span>
            </div>

            <div className="min-h-0 flex-1 overflow-auto px-2 pb-3">
                {documents.length === 0 && (
                    <button
                        type="button"
                        onClick={onCreate}
                        className="mt-2 flex w-full flex-col items-center rounded-md border border-dashed border-[var(--axon-panel-border)] px-5 py-8 text-center transition-colors hover:border-[var(--axon-syntax-function)]"
                    >
                        <MessageSquareText
                            size={20}
                            className="mb-2 opacity-35"
                        />
                        <span className="text-[11px] font-medium">
                            Start a planning thread
                        </span>
                        <span className="mt-1 text-[10px] leading-4 opacity-45">
                            Talk through an idea, decision, or task in Markdown.
                        </span>
                    </button>
                )}

                {documents.map((document) => {
                    const Icon = kindIcon(document.kind);
                    return (
                        <button
                            key={document.id}
                            type="button"
                            onClick={() => onOpen(document)}
                            className="group flex w-full gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-[var(--axon-panel-overlay-hover)]"
                        >
                            <Icon
                                size={14}
                                className={`mt-0.5 shrink-0 ${KIND_STYLES[document.kind]}`}
                            />
                            <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2">
                                    <span className="truncate text-[12px]">
                                        {document.title}
                                    </span>
                                    <span className="shrink-0 text-[9px] opacity-35">
                                        {KIND_LABELS[document.kind]}
                                    </span>
                                </span>
                                <span className="mt-1 block truncate text-[10px] leading-4 opacity-45">
                                    {documentPreview(document.content)}
                                </span>
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
