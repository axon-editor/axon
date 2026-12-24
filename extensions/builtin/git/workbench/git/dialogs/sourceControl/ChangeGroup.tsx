/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type ReactNode } from "react";
import { FileDiff, Minus, Plus, RotateCcw } from "lucide-react";
import { type GitChange } from "@axon-editor/shared/workspace/git";
import {
    getGitChangeSideState,
    type GitChangeSide,
} from "@axon-editor/shared/git/changeState";
import Tooltip from "@axon-editor/renderer/shared/components/primitives/Tooltip";
import { getGitFileStateBadgeStyle } from "../../lib/gitTheme";
import { changeLabel, getFileName } from "./changeUtils";

export const ChangeGroup = ({
    title,
    side,
    changes,
    selectedPath,
    onSelect,
    onOpenFile,
    onOpenDiff,
    onRunAction,
    runningAction,
}: {
    title: string;
    side: GitChangeSide;
    changes: GitChange[];
    selectedPath: string | null;
    onSelect: (change: GitChange) => void;
    onOpenFile: (path: string) => void;
    onOpenDiff: (path: string) => void;
    onRunAction: (
        change: GitChange,
        action: "stage" | "unstage" | "discard",
    ) => void;
    runningAction: string | null;
}) => {
    return (
        <div className="mb-3">
            <div className="px-3 pb-1 text-[10px] font-medium uppercase tracking-wide text-[var(--axon-editor-foreground)] opacity-45">
                {title} {changes.length}
            </div>
            {changes.map((change) => {
                const selected = change.path === selectedPath;
                const canStage = change.unstaged;
                const canUnstage = change.staged;
                const canDiscard = change.unstaged;
                return (
                    <div
                        key={`${title}:${change.path}`}
                        className={`grid w-full cursor-pointer grid-cols-[24px_1fr] items-center gap-2 px-3 py-1.5 text-left transition-colors ${
                            selected
                                ? "bg-[var(--axon-panel-overlay-hover)] text-[var(--axon-editor-foreground)]"
                                : "text-[var(--axon-editor-foreground)] opacity-65 hover:bg-[var(--axon-panel-background)] hover:text-[var(--axon-editor-foreground)]"
                        }`}
                        onClick={() => onSelect(change)}
                        onDoubleClick={() => onOpenFile(change.absolutePath)}
                    >
                        <span
                            className="rounded px-1.5 py-0.5 text-center text-[10px]"
                            style={getGitFileStateBadgeStyle(
                                getGitChangeSideState(change, side),
                            )}
                        >
                            {changeLabel(change, side)}
                        </span>
                        <span className="min-w-0 pr-1">
                            <span className="block truncate text-[12px]">
                                {getFileName(change.path)}
                            </span>
                            <span className="block truncate text-[10px] text-[var(--axon-editor-foreground)] opacity-45">
                                {change.path}
                            </span>
                        </span>
                        {selected && (
                            <div className="col-span-2 ml-[32px] mt-1 flex items-center gap-1">
                                <GitActionButton
                                    label="Open diff"
                                    disabled={false}
                                    onClick={() =>
                                        onOpenDiff(change.absolutePath)
                                    }
                                >
                                    <FileDiff size={12} />
                                </GitActionButton>
                                <GitActionButton
                                    label="Stage file"
                                    disabled={
                                        !canStage ||
                                        runningAction === `stage:${change.path}`
                                    }
                                    onClick={() => onRunAction(change, "stage")}
                                >
                                    <Plus size={12} />
                                </GitActionButton>
                                <GitActionButton
                                    label="Unstage file"
                                    disabled={
                                        !canUnstage ||
                                        runningAction ===
                                            `unstage:${change.path}`
                                    }
                                    onClick={() =>
                                        onRunAction(change, "unstage")
                                    }
                                >
                                    <Minus size={12} />
                                </GitActionButton>
                                <GitActionButton
                                    label="Discard unstaged changes"
                                    disabled={
                                        !canDiscard ||
                                        runningAction ===
                                            `discard:${change.path}`
                                    }
                                    danger
                                    onClick={() =>
                                        onRunAction(change, "discard")
                                    }
                                >
                                    <RotateCcw size={12} />
                                </GitActionButton>
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

const GitActionButton = ({
    label,
    disabled,
    danger,
    onClick,
    children,
}: {
    label: string;
    disabled: boolean;
    danger?: boolean;
    onClick: () => void;
    children: ReactNode;
}) => {
    return (
        <Tooltip label={label} side="bottom">
            <button
                type="button"
                disabled={disabled}
                aria-label={label}
                onClick={(event) => {
                    event.stopPropagation();
                    if (!disabled) onClick();
                }}
                className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                    disabled
                        ? "cursor-not-allowed text-[var(--axon-editor-foreground)] opacity-30"
                        : danger
                          ? "cursor-pointer text-[var(--axon-editor-foreground)] opacity-45 hover:bg-[var(--axon-danger-background)] hover:text-[var(--axon-danger-foreground)] hover:opacity-100"
                          : "cursor-pointer text-[var(--axon-editor-foreground)] opacity-45 hover:bg-[var(--axon-panel-overlay-hover)] hover:text-[var(--axon-syntax-function)] hover:opacity-100"
                }`}
            >
                {children}
            </button>
        </Tooltip>
    );
};
