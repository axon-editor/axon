/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useMemo } from "react";
import {
    ArrowLeft,
    CheckCircle2,
    PackageX,
    RefreshCw,
    Sparkles,
    TriangleAlert,
} from "lucide-react";
import {
    type ExtensionState,
    type ExtensionsWindowIntent,
} from "../../../../../shared/extensions/extensions";
import { ExtensionDetailPanel } from "../../components/detail/ExtensionDetailPanel";
import { ExtensionsGalleryCard } from "./ExtensionsGalleryCard";
import { ExtensionsWindowHeader } from "./ExtensionsWindowHeader";
import {
    useExtensionsBrowser,
    type ExtensionFilter,
} from "../state/useExtensionsBrowser";
import type { ExtensionListModel } from "../../lib/listingModels";

interface Props {
    folderPath: string | null;
    extensionState: ExtensionState | null;
    onExtensionsChanged: (state: ExtensionState) => void;
    intent: ExtensionsWindowIntent | null;
    onClose: () => void;
}

const INSTALLED_GROUPS: Array<{
    label: string;
    kinds: ExtensionListModel["kind"][];
}> = [
    { label: "Themes", kinds: ["theme"] },
    { label: "Icon themes", kinds: ["icon-theme"] },
    { label: "Languages", kinds: ["language"] },
    { label: "Views", kinds: ["view"] },
    {
        label: "Tools",
        kinds: ["tool", "agent", "terminal", "debugger"],
    },
    { label: "Other", kinds: ["mixed"] },
];

export const ExtensionsBrowserSurface = ({
    folderPath,
    extensionState,
    onExtensionsChanged,
    intent,
    onClose,
}: Props) => {
    const browser = useExtensionsBrowser({
        folderPath,
        extensionState,
        onExtensionsChanged,
        intent,
    });

    const {
        activeTab,
        busyAction,
        messageTone,
        searchQuery,
        selectedModel,
        visibleModels,
    } = browser;

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            if (document.querySelector(".axon-select-popover")) return;
            if (browser.selectedModel) {
                browser.setSelectedId(null);
                return;
            }
            onClose();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [browser, onClose]);

    const changeFilter = (filter: ExtensionFilter) => {
        browser.setActiveFilter(filter);
        browser.setSelectedId(null);
    };

    const openWebview = (extensionId: string) => {
        void window.axon.openExtensionWebview?.(extensionId);
        onClose();
    };

    const { featuredModel, remainingDownloads } = useMemo(() => {
        if (
            activeTab !== "downloads" ||
            searchQuery.trim().length > 0 ||
            browser.activeFilter !== "all"
        ) {
            return {
                featuredModel: null,
                remainingDownloads: visibleModels,
            };
        }
        const [first, ...rest] = visibleModels;
        return {
            featuredModel: first ?? null,
            remainingDownloads: rest,
        };
    }, [activeTab, browser.activeFilter, searchQuery, visibleModels]);

    const installedSections = useMemo(() => {
        if (activeTab !== "installed" || browser.activeFilter !== "all") {
            return [{ label: "", models: visibleModels }];
        }
        const groups = INSTALLED_GROUPS.map((group) => ({
            label: group.label,
            models: visibleModels.filter((model) =>
                group.kinds.includes(model.kind),
            ),
        })).filter((group) => group.models.length > 0);
        return groups.length > 0
            ? groups
            : [{ label: "", models: visibleModels }];
    }, [activeTab, browser.activeFilter, visibleModels]);

    const renderGallery = () => {
        if (activeTab === "installed" && visibleModels.length === 0) {
            return (
                <div className="flex min-h-[280px] flex-col items-center justify-center gap-2 px-6 text-center text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                    <PackageX size={26} className="opacity-50" />
                    {searchQuery
                        ? `Nothing matches "${searchQuery}".`
                        : "No installed extensions match this filter."}
                </div>
            );
        }
        if (activeTab === "downloads" && !browser.marketplaceState) {
            return (
                <div className="flex min-h-[280px] items-center justify-center gap-2 px-6 text-[12px] text-[var(--axon-editor-foreground)] opacity-50">
                    <RefreshCw size={15} className="animate-spin" />
                    Loading extension downloads.
                </div>
            );
        }
        if (visibleModels.length === 0) {
            return (
                <div className="flex min-h-[280px] flex-col items-center justify-center gap-2 px-6 text-center text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                    <PackageX size={26} className="opacity-50" />
                    {searchQuery
                        ? `Nothing matches "${searchQuery}".`
                        : "No extensions match this filter."}
                </div>
            );
        }

        if (activeTab === "downloads") {
            return (
                <div className="space-y-6">
                    {featuredModel && (
                        <section>
                            <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--axon-editor-foreground)] opacity-45">
                                <Sparkles
                                    size={13}
                                    className="text-[var(--axon-accent)]"
                                />
                                Featured
                            </div>
                            <ExtensionsGalleryCard
                                item={featuredModel}
                                variant="hero"
                                busy={busyAction !== null}
                                installing={
                                    busyAction ===
                                    `download:${featuredModel.id}`
                                }
                                onOpen={browser.setSelectedId}
                                onOpenWebview={openWebview}
                                onInstall={(extensionId) =>
                                    void browser.installExtensionPackage(
                                        extensionId,
                                    )
                                }
                            />
                        </section>
                    )}

                    {remainingDownloads.length > 0 && (
                        <section>
                            <div className="mb-3 flex items-center justify-between gap-3">
                                <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--axon-editor-foreground)] opacity-45">
                                    All downloads
                                </div>
                                {browser.remoteItemCount > 0 && (
                                    <span className="rounded-full bg-[var(--axon-accent-muted)] px-2 py-0.5 text-[10px] text-[var(--axon-accent)]">
                                        {browser.remoteItemCount} from registry
                                    </span>
                                )}
                            </div>
                            <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
                                {remainingDownloads.map((item) => (
                                    <ExtensionsGalleryCard
                                        key={item.id}
                                        item={item}
                                        busy={busyAction !== null}
                                        installing={
                                            busyAction === `download:${item.id}`
                                        }
                                        onOpen={browser.setSelectedId}
                                        onOpenWebview={openWebview}
                                        onInstall={(extensionId) =>
                                            void browser.installExtensionPackage(
                                                extensionId,
                                            )
                                        }
                                    />
                                ))}
                            </div>
                        </section>
                    )}
                </div>
            );
        }

        return (
            <div className="space-y-7">
                {installedSections.map((section) => (
                    <section key={section.label || "installed"}>
                        <div className="mb-3 flex items-center justify-between gap-3">
                            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--axon-editor-foreground)] opacity-45">
                                {section.label || "Installed"}
                            </div>
                            <span className="text-[10px] tabular-nums text-[var(--axon-editor-foreground)] opacity-40">
                                {section.models.length}
                            </span>
                        </div>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
                            {section.models.map((item) => (
                                <ExtensionsGalleryCard
                                    key={item.id}
                                    item={item}
                                    busy={busyAction !== null}
                                    installing={false}
                                    onOpen={browser.setSelectedId}
                                    onOpenWebview={openWebview}
                                    onInstall={(extensionId) =>
                                        void browser.installExtensionPackage(
                                            extensionId,
                                        )
                                    }
                                    onToggle={(extensionId, enabled) =>
                                        void browser.toggleExtension(
                                            extensionId,
                                            enabled,
                                        )
                                    }
                                />
                            ))}
                        </div>
                    </section>
                ))}
            </div>
        );
    };

    return (
        <div className="flex h-full min-h-0 flex-col bg-[var(--axon-editor-background)] text-[var(--axon-editor-foreground)]">
            <ExtensionsWindowHeader
                activeTab={activeTab}
                activeFilter={browser.activeFilter}
                filterGroups={browser.filterGroups}
                installedCount={
                    browser.userInstalledCount + browser.bundledCount
                }
                downloadsCount={browser.marketplaceState?.items.length ?? 0}
                searchQuery={searchQuery}
                busyAction={busyAction}
                onTabChange={browser.setActiveTab}
                onFilterChange={changeFilter}
                onSearchChange={(query) => {
                    browser.setSearchQuery(query);
                    browser.setSelectedId(null);
                }}
                onOpenFolder={() => void browser.openExtensionsFolder()}
                onReload={() => void browser.reloadExtensions()}
                onClose={onClose}
            />

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {selectedModel ? (
                    <div className="mx-auto w-full max-w-[1060px] px-6 py-5">
                        <button
                            type="button"
                            onClick={() => browser.setSelectedId(null)}
                            className="mb-4 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] px-2.5 text-[11px] text-[var(--axon-editor-foreground)] opacity-70 transition-colors hover:border-[var(--axon-accent)] hover:opacity-100"
                        >
                            <ArrowLeft size={13} />
                            Back to {activeTab}
                        </button>
                        <div className="rounded-2xl border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)]">
                            <ExtensionDetailPanel
                                item={selectedModel}
                                variant={
                                    activeTab === "installed"
                                        ? "installed"
                                        : "download"
                                }
                                placeholder={null}
                                busy={busyAction !== null}
                                installing={browser.installing}
                                confirmingUninstall={
                                    browser.confirmingUninstallId ===
                                    selectedModel.id
                                }
                                onToggle={(extensionId, enabled) =>
                                    void browser.toggleExtension(
                                        extensionId,
                                        enabled,
                                    )
                                }
                                onRequestUninstall={(extensionId) =>
                                    browser.requestUninstall(extensionId)
                                }
                                onConfirmUninstall={(extensionId) =>
                                    void browser.uninstallExtension(extensionId)
                                }
                                onOpen={(extensionId) => {
                                    void window.axon.openExtensionWebview?.(
                                        extensionId,
                                    );
                                    onClose();
                                }}
                                onInstall={(extensionId) =>
                                    void browser.installExtensionPackage(
                                        extensionId,
                                    )
                                }
                            />
                        </div>
                    </div>
                ) : (
                    <div className="mx-auto w-full max-w-[1320px] px-6 py-5">
                        {renderGallery()}
                    </div>
                )}
            </div>

            {browser.message && (
                <div
                    className={`flex shrink-0 items-start gap-2 border-t px-5 py-2.5 text-[11px] ${
                        messageTone === "error"
                            ? "border-[#3a2024] bg-[#1b0f13] text-[#ff9aa2]"
                            : "border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] text-[var(--axon-editor-foreground)]"
                    }`}
                >
                    {messageTone === "error" ? (
                        <TriangleAlert size={13} className="mt-0.5 shrink-0" />
                    ) : (
                        <CheckCircle2 size={13} className="mt-0.5 shrink-0" />
                    )}
                    <span>{browser.message}</span>
                </div>
            )}
        </div>
    );
};
