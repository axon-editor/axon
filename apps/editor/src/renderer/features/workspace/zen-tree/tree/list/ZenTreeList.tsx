/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { KeyboardEvent, RefObject } from "react";
import { FolderOpen } from "lucide-react";
import type { FileNode } from "@axon-editor/renderer/shared/lib/backend/api";
import ModalEmptyState from "@axon-editor/renderer/shared/components/modals/empty/ModalEmptyState";
import ZenTreeSectionHeader from "../../overlay/section/ZenTreeSectionHeader";
import { normalizeTreePath } from "../../shared/zenTreePath";
import type { GitTone } from "../../shared/types";
import ZenTreeRow from "../rows/components/ZenTreeRow";
import type { TreeRow } from "../rows/model/zenTreeRows";

interface Props {
    rows: TreeRow[];
    activeIndex: number;
    expandedPaths: Set<string>;
    loadingPaths: Set<string>;
    gitDecorations: Map<string, GitTone>;
    ignoredPathSet: Set<string>;
    loading: boolean;
    hasTree: boolean;
    listRef: RefObject<HTMLDivElement | null>;
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
    onRowSelect: (index: number, node: FileNode) => void;
}

export default function ZenTreeList({
    rows,
    activeIndex,
    expandedPaths,
    loadingPaths,
    gitDecorations,
    ignoredPathSet,
    loading,
    hasTree,
    listRef,
    onKeyDown,
    onRowSelect,
}: Props) {
    const itemCountLabel =
        loading && rows.length === 0
            ? "loading"
            : `${rows.length} ${rows.length === 1 ? "item" : "items"}`;

    return (
        <div
            ref={listRef}
            role="tree"
            tabIndex={0}
            aria-label="Workspace files"
            aria-activedescendant={
                rows.length > 0 ? `zen-tree-row-${activeIndex}` : undefined
            }
            onKeyDown={onKeyDown}
            className="max-h-[58vh] min-h-[10rem] overflow-auto outline-none"
        >
            <ZenTreeSectionHeader label="Explorer" meta={itemCountLabel} />
            {rows.length === 0 ? (
                <ModalEmptyState
                    icon={FolderOpen}
                    title={
                        loading
                            ? "Loading workspace"
                            : hasTree
                              ? "No files in this workspace"
                              : "No workspace open"
                    }
                    description={
                        loading
                            ? "Reading the active folder."
                            : hasTree
                              ? "The active folder does not contain any files."
                              : "Open a folder to browse its files."
                    }
                />
            ) : (
                rows.map((row, index) => {
                    const { node, depth } = row;
                    const expanded =
                        node.is_dir && expandedPaths.has(node.path);
                    const isLoading = expanded && loadingPaths.has(node.path);
                    const normalizedPath = normalizeTreePath(node.path);

                    return (
                        <ZenTreeRow
                            key={node.path}
                            node={node}
                            depth={depth}
                            index={index}
                            active={index === activeIndex}
                            expanded={expanded}
                            loading={isLoading}
                            tone={gitDecorations.get(normalizedPath)}
                            ignored={ignoredPathSet.has(normalizedPath)}
                            onSelect={onRowSelect}
                        />
                    );
                })
            )}
        </div>
    );
}
