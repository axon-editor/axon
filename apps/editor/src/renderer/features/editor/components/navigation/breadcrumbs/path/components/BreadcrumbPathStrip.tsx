/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ChevronLeft, ChevronRight } from "lucide-react";
import {
    useEffect,
    useState,
    type MouseEvent,
    type WheelEvent,
} from "react";
import {
    BREADCRUMB_VISIBLE_COUNT,
    type BreadcrumbPathItem,
} from "../model/breadcrumbPath";

interface Props {
    items: BreadcrumbPathItem[];
    filePath: string;
    onSelectFolder: (
        item: BreadcrumbPathItem,
        event: MouseEvent<HTMLButtonElement>,
    ) => void;
    onOpenFile: () => void;
    onFileContextMenu: (
        event: MouseEvent<HTMLButtonElement>,
        path: string,
    ) => void;
}

const getMaxStartIndex = (itemCount: number) =>
    Math.max(0, itemCount - BREADCRUMB_VISIBLE_COUNT);

const scrollButtonClassName =
    "flex h-7 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-55 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100";

export const BreadcrumbPathStrip = ({
    items,
    filePath,
    onSelectFolder,
    onOpenFile,
    onFileContextMenu,
}: Props) => {
    const maxStartIndex = getMaxStartIndex(items.length);
    const [startIndex, setStartIndex] = useState(maxStartIndex);

    // A file change should always reveal the current file again. Keeping the
    // previous scroll window would leave long paths showing an unrelated prefix.
    useEffect(() => {
        setStartIndex(getMaxStartIndex(items.length));
    }, [filePath, items.length]);

    const clampedStart = Math.min(startIndex, maxStartIndex);
    const visibleItems = items.slice(
        clampedStart,
        clampedStart + BREADCRUMB_VISIBLE_COUNT,
    );
    const canScrollLeft = clampedStart > 0;
    const canScrollRight = clampedStart < maxStartIndex;

    const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
        if (items.length <= BREADCRUMB_VISIBLE_COUNT) return;
        const horizontalDelta = Math.abs(event.deltaX);
        const verticalDelta = Math.abs(event.deltaY);
        const delta =
            horizontalDelta > verticalDelta
                ? event.deltaX
                : event.shiftKey
                  ? event.deltaY
                  : 0;
        if (delta === 0) return;
        event.preventDefault();
        setStartIndex((current) => {
            const base = Math.min(current, maxStartIndex);
            return delta > 0
                ? Math.min(maxStartIndex, base + 1)
                : Math.max(0, base - 1);
        });
    };

    return (
        <div
            className="flex min-w-0 items-center gap-1 overflow-hidden"
            onWheel={handleWheel}
        >
            {canScrollLeft && (
                <button
                    type="button"
                    aria-label="Show earlier breadcrumb folders"
                    title="Show earlier folders"
                    onClick={() =>
                        setStartIndex(Math.max(0, clampedStart - 1))
                    }
                    className={scrollButtonClassName}
                >
                    <ChevronLeft size={12} />
                </button>
            )}
            {visibleItems.map((item, index) => {
                const globalIndex = clampedStart + index;
                const isLast = globalIndex === items.length - 1;
                return (
                    <span
                        key={item.path}
                        className="flex min-w-0 items-center gap-1"
                    >
                        {index > 0 && (
                            <ChevronRight
                                size={12}
                                className="shrink-0 opacity-35"
                            />
                        )}
                        <button
                            type="button"
                            title={item.path}
                            onClick={(event) => {
                                if (isLast && !item.isDirectory) {
                                    onOpenFile();
                                    return;
                                }
                                onSelectFolder(item, event);
                            }}
                            onContextMenu={
                                item.isDirectory
                                    ? undefined
                                    : (event) =>
                                          onFileContextMenu(event, item.path)
                            }
                            className={
                                isLast && !item.isDirectory
                                    ? "max-w-[260px] cursor-pointer truncate rounded px-1.5 py-1 text-[var(--axon-editor-foreground)] opacity-75 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                                    : "max-w-[180px] cursor-pointer truncate rounded px-1.5 py-1 text-left text-[var(--axon-editor-foreground)] opacity-65 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                            }
                        >
                            {item.name}
                        </button>
                    </span>
                );
            })}
            {canScrollRight && (
                <button
                    type="button"
                    aria-label="Show later breadcrumb folders"
                    title="Show later folders"
                    onClick={() =>
                        setStartIndex(Math.min(maxStartIndex, clampedStart + 1))
                    }
                    className={scrollButtonClassName}
                >
                    <ChevronRight size={12} />
                </button>
            )}
        </div>
    );
};
