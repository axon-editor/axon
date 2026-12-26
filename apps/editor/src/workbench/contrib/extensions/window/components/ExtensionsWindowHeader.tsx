/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    Blocks,
    Download,
    FolderOpen,
    Package,
    RefreshCw,
    Search,
    X,
} from "lucide-react";
import type {
    ExtensionFilter,
    ExtensionFilterGroup,
    ExtensionTab,
} from "../state/useExtensionsBrowser";

interface Props {
    activeTab: ExtensionTab;
    activeFilter: ExtensionFilter;
    filterGroups: ExtensionFilterGroup[];
    installedCount: number;
    downloadsCount: number;
    searchQuery: string;
    busyAction: string | null;
    onTabChange: (tab: ExtensionTab) => void;
    onFilterChange: (filter: ExtensionFilter) => void;
    onSearchChange: (query: string) => void;
    onOpenFolder: () => void;
    onReload: () => void;
    onClose: () => void;
}

const TABS: Array<{
    id: ExtensionTab;
    label: string;
    icon: typeof Package;
}> = [
    { id: "installed", label: "Installed", icon: Package },
    { id: "downloads", label: "Downloads", icon: Download },
];

export const ExtensionsWindowHeader = ({
    activeTab,
    activeFilter,
    filterGroups,
    installedCount,
    downloadsCount,
    searchQuery,
    busyAction,
    onTabChange,
    onFilterChange,
    onSearchChange,
    onOpenFolder,
    onReload,
    onClose,
}: Props) => {
    const counts: Record<ExtensionTab, number> = {
        installed: installedCount,
        downloads: downloadsCount,
    };
    const filterOptions = filterGroups.flatMap((group) => group.options);

    return (
        <header className="shrink-0 border-b border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] px-6 pt-4 pb-3">
            <div className="flex items-center gap-4">
                <div className="flex min-w-0 shrink-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--axon-accent-muted)] text-[var(--axon-accent)]">
                        <Blocks size={17} />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-[17px] font-semibold leading-5 text-[var(--axon-editor-foreground)]">
                            Extensions
                        </h1>
                        <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--axon-editor-foreground)] opacity-40">
                            Storefront
                        </p>
                    </div>
                </div>

                <div className="flex h-10 min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] px-3 focus-within:border-[var(--axon-accent)]">
                    <Search
                        size={15}
                        className="shrink-0 text-[var(--axon-editor-foreground)] opacity-40"
                    />
                    <input
                        value={searchQuery}
                        onChange={(event) => onSearchChange(event.target.value)}
                        placeholder="Search extensions, themes, icon packs..."
                        spellCheck={false}
                        autoFocus
                        className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-[var(--axon-editor-foreground)] outline-none placeholder:text-[var(--axon-editor-foreground)] placeholder:opacity-35"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => onSearchChange("")}
                            aria-label="Clear search"
                            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                        >
                            <X size={13} />
                        </button>
                    )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                    <button
                        type="button"
                        onClick={onOpenFolder}
                        disabled={busyAction !== null}
                        className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-overlay-hover)] px-3 text-[12px] text-[var(--axon-editor-foreground)] transition-colors hover:border-[var(--axon-accent)] disabled:cursor-default disabled:opacity-55"
                    >
                        <FolderOpen size={13} />
                        Folder
                    </button>
                    <button
                        type="button"
                        onClick={onReload}
                        disabled={busyAction !== null}
                        className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-overlay-hover)] px-3 text-[12px] text-[var(--axon-editor-foreground)] transition-colors hover:border-[var(--axon-accent)] disabled:cursor-default disabled:opacity-55"
                    >
                        <RefreshCw
                            size={13}
                            className={
                                busyAction === "reload" ? "animate-spin" : ""
                            }
                        />
                        Reload
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close extensions"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                    >
                        <X size={15} />
                    </button>
                </div>
            </div>

            <div className="mt-3 flex items-center gap-3">
                <div className="flex shrink-0 rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] p-0.5">
                    {TABS.map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => onTabChange(tab.id)}
                                className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-[12px] font-medium transition-colors ${
                                    active
                                        ? "bg-[var(--axon-panel-overlay-hover)] text-[var(--axon-editor-foreground)]"
                                        : "text-[var(--axon-editor-foreground)] opacity-50 hover:opacity-85"
                                }`}
                            >
                                <Icon
                                    size={13}
                                    className={
                                        active
                                            ? "text-[var(--axon-accent)]"
                                            : ""
                                    }
                                />
                                {tab.label}
                                <span className="rounded bg-[var(--axon-panel-background)] px-1.5 py-0.5 text-[10px] tabular-nums opacity-60">
                                    {counts[tab.id]}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
                    {filterOptions.map((option) => {
                        const active = option.id === activeFilter;
                        return (
                            <button
                                key={option.id}
                                type="button"
                                onClick={() => onFilterChange(option.id)}
                                className={`flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] transition-colors ${
                                    active
                                        ? "border-[var(--axon-accent)] bg-[var(--axon-accent-muted)] text-[var(--axon-editor-foreground)]"
                                        : "border-[var(--axon-panel-border)] text-[var(--axon-editor-foreground)] opacity-55 hover:border-[var(--axon-editor-foreground)] hover:opacity-90"
                                }`}
                            >
                                {option.label}
                                <span className="text-[10px] tabular-nums opacity-45">
                                    {option.count}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>
        </header>
    );
};
