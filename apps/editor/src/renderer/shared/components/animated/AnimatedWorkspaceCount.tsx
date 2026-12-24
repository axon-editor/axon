/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Folder, File } from "lucide-react";
import Tooltip from "../primitives/Tooltip";
import { useDirectionalCount } from "./useDirectionalCount";

interface Props {
    files: number;
    folders: number;
}

export default function AnimatedWorkspaceCount({ files, folders }: Props) {
    const animatedFiles = useDirectionalCount(files);
    const animatedFolders = useDirectionalCount(folders);

    return (
        <Tooltip
            label={`${files.toLocaleString()} files · ${folders.toLocaleString()} folders`}
            side="top"
        >
            <span
                className="flex cursor-default items-center gap-1.5 text-[10px] text-[var(--axon-editor-foreground)] opacity-50"
                aria-label={`${files.toLocaleString()} files and ${folders.toLocaleString()} folders`}
            >
                <span className="inline-flex items-center gap-1">
                    <File size={11} />
                    <RollingCount state={animatedFiles} />
                </span>
                <span className="opacity-35">·</span>
                <span className="inline-flex items-center gap-1">
                    <Folder size={11} />
                    <RollingCount state={animatedFolders} />
                </span>
            </span>
        </Tooltip>
    );
}

function RollingCount({
    state,
}: {
    state: ReturnType<typeof useDirectionalCount>;
}) {
    const from = formatWorkspaceCount(state.from);
    const to = formatWorkspaceCount(state.to);
    if (state.direction === "idle") return <span>{to}</span>;
    const width = Math.max(from.length, to.length);
    const previous = from.padStart(width, " ");
    const next = to.padStart(width, " ");
    return (
        <span className="axon-count-roll" aria-hidden="true">
            {Array.from(next).map((character, index) =>
                character === previous[index] ? (
                    <span
                        key={`${state.animationId}-${index}`}
                        className="axon-count-roll__static"
                    >
                        {character}
                    </span>
                ) : (
                    <span
                        key={`${state.animationId}-${index}`}
                        className="axon-count-roll__digit"
                    >
                        <span
                            className={`axon-count-roll__value axon-count-roll__value--old-${state.direction}`}
                        >
                            {previous[index]}
                        </span>
                        <span
                            className={`axon-count-roll__value axon-count-roll__value--new-${state.direction}`}
                        >
                            {character}
                        </span>
                    </span>
                ),
            )}
        </span>
    );
}

function formatWorkspaceCount(value: number) {
    if (value < 10_000) return value.toLocaleString();
    if (value < 1_000_000)
        return `${trimTrailingZero((value / 1_000).toFixed(1))}K`;
    return `${trimTrailingZero((value / 1_000_000).toFixed(1))}M`;
}

function trimTrailingZero(value: string) {
    return value.endsWith(".0") ? value.slice(0, -2) : value;
}
