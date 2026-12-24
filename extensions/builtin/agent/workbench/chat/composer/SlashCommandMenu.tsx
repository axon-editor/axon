/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    Bug,
    FileText,
    GitCommit,
    HelpCircle,
    Lightbulb,
    RefreshCw,
    Search,
} from "lucide-react";
import { useRef } from "react";
import { type AiActionId } from "@axon-editor/shared/ai/ai";
import { usePopoverDismiss } from "../../lib/hooks/usePopoverDismiss";

interface SlashCommandMenuProps {
    onSelect: (action: AiActionId) => void;
    onDismiss: () => void;
}

interface SlashCommand {
    id: AiActionId;
    label: string;
    description: string;
    icon: typeof HelpCircle;
}

const commands: SlashCommand[] = [
    {
        id: "agent",
        label: "Agent",
        description: "Let Axon decide and act",
        icon: HelpCircle,
    },
    {
        id: "fix-problem",
        label: "Fix",
        description: "Fix a problem",
        icon: Bug,
    },
    {
        id: "explain-selection",
        label: "Explain",
        description: "Explain code",
        icon: Lightbulb,
    },
    {
        id: "refactor-selection",
        label: "Refactor",
        description: "Refactor code",
        icon: RefreshCw,
    },
    {
        id: "review-git-diff",
        label: "Review",
        description: "Review git changes",
        icon: Search,
    },
    {
        id: "draft-commit-message",
        label: "Commit",
        description: "Draft commit message",
        icon: GitCommit,
    },
    {
        id: "generate-tests",
        label: "Test",
        description: "Generate tests",
        icon: FileText,
    },
];

export default function SlashCommandMenu({
    onSelect,
    onDismiss,
}: SlashCommandMenuProps) {
    const menuRef = useRef<HTMLDivElement>(null);
    usePopoverDismiss(menuRef, true, onDismiss);

    return (
        <div
            ref={menuRef}
            className="axon-popup-surface axon-agent-popup absolute bottom-full left-0 z-30 mb-1 w-[210px] overflow-hidden rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] shadow-xl shadow-black/40"
        >
            <div className="px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--axon-editor-foreground)] opacity-30">
                Commands
            </div>
            {commands.map((command) => {
                const Icon = command.icon;
                return (
                    <button
                        key={command.id}
                        type="button"
                        onClick={() => onSelect(command.id)}
                        className="flex w-full cursor-pointer items-center gap-2 px-2.5 py-1.5 text-left opacity-70 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                    >
                        <Icon
                            size={12}
                            className="shrink-0 text-[var(--axon-syntax-function)]"
                        />
                        <div className="min-w-0">
                            <div className="text-[11px] font-medium text-[var(--axon-editor-foreground)]">
                                /{command.label}
                            </div>
                            <div className="text-[10px] text-[var(--axon-editor-foreground)] opacity-45">
                                {command.description}
                            </div>
                        </div>
                    </button>
                );
            })}
        </div>
    );
}
