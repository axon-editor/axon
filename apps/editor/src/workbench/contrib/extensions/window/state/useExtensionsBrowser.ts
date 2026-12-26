/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect, useMemo, useState } from "react";
import {
    type ExtensionMarketplaceState,
    type ExtensionState,
    type ExtensionsWindowIntent,
} from "../../../../../shared/extensions/extensions";
import {
    getErrorMessage,
    hasMarketplaceApi,
    matchesSearch,
} from "../../lib/extensionModalUtils";
import {
    toDownloadListModel,
    toInstalledListModel,
    type ExtensionListModel,
} from "../../lib/listingModels";
import { summarizeExtension } from "../../lib/extensionSummaries";

export type ExtensionTab = "installed" | "downloads";
export type ExtensionFilter =
    | "all"
    | "user"
    | "bundled"
    | "remote"
    | "local"
    | "themes"
    | "icon-themes"
    | "languages"
    | "views"
    | "games"
    | "tools"
    | "other";

export interface ExtensionFilterOption {
    id: ExtensionFilter;
    label: string;
    count: number;
}

export interface ExtensionFilterGroup {
    id: string;
    label: string;
    options: ExtensionFilterOption[];
}

const KIND_FILTER_MAP: Record<string, ExtensionFilter> = {
    theme: "themes",
    "icon-theme": "icon-themes",
    language: "languages",
    view: "views",
    tool: "tools",
    agent: "tools",
    terminal: "tools",
    debugger: "tools",
    mixed: "tools",
};

const CATEGORY_KEYWORDS: Record<
    Exclude<ExtensionFilter, "all" | "user" | "bundled" | "remote" | "local">,
    string[]
> = {
    themes: ["theme", "themes"],
    "icon-themes": ["icon", "icons", "icon-theme", "icon themes"],
    languages: ["language", "languages", "syntax"],
    views: ["view", "views"],
    games: ["game", "games", "arcade"],
    tools: ["tool", "tools", "plugin", "extension"],
    other: [],
};

const hasCategoryKeyword = (
    model: ExtensionListModel,
    filter: ExtensionFilter,
) => {
    if (
        filter === "all" ||
        filter === "user" ||
        filter === "bundled" ||
        filter === "remote" ||
        filter === "local"
    ) {
        return false;
    }
    const words = [...model.keywords, ...model.contributionLabels].map((word) =>
        word.toLowerCase(),
    );
    return (CATEGORY_KEYWORDS[filter] ?? []).some((keyword) =>
        words.some((word) => word.includes(keyword)),
    );
};

const matchesCategory = (
    model: ExtensionListModel,
    filter: ExtensionFilter,
): boolean => {
    switch (filter) {
        case "themes":
            return model.kind === "theme" || hasCategoryKeyword(model, filter);
        case "icon-themes":
            return (
                model.kind === "icon-theme" || hasCategoryKeyword(model, filter)
            );
        case "languages":
            return (
                model.kind === "language" || hasCategoryKeyword(model, filter)
            );
        case "views":
            return model.kind === "view" || hasCategoryKeyword(model, filter);
        case "games":
            return hasCategoryKeyword(model, filter);
        case "tools":
            return (
                KIND_FILTER_MAP[model.kind] === "tools" ||
                hasCategoryKeyword(model, filter)
            );
        default:
            return true;
    }
};

const matchesFilter = (
    model: ExtensionListModel,
    filter: ExtensionFilter,
): boolean => {
    if (filter === "all") return true;
    if (filter === "user") return !model.builtin;
    if (filter === "bundled") return model.builtin;
    if (filter === "remote") return model.sourceLabel === "remote";
    if (filter === "local") return model.sourceLabel !== "remote";
    if (filter === "other") {
        return ![
            "themes",
            "icon-themes",
            "languages",
            "views",
            "games",
            "tools",
        ]
            .map((category) => category as ExtensionFilter)
            .some((category) => matchesCategory(model, category));
    }
    return matchesCategory(model, filter);
};

const createFilterGroups = (
    activeTab: ExtensionTab,
    installedModels: ExtensionListModel[],
    downloadModels: ExtensionListModel[],
): ExtensionFilterGroup[] => {
    const models = activeTab === "installed" ? installedModels : downloadModels;
    const count = (filter: ExtensionFilter) =>
        models.filter((model) => matchesFilter(model, filter)).length;
    const libraryOptions: ExtensionFilterOption[] =
        activeTab === "installed"
            ? [
                  { id: "all", label: "All installed", count: models.length },
                  { id: "user", label: "User installed", count: count("user") },
                  { id: "bundled", label: "Bundled", count: count("bundled") },
              ]
            : [
                  { id: "all", label: "All downloads", count: models.length },
                  {
                      id: "remote",
                      label: "Remote registry",
                      count: count("remote"),
                  },
                  {
                      id: "local",
                      label: "Local marketplace",
                      count: count("local"),
                  },
              ];
    const categoryFilters: Array<{
        id: ExtensionFilter;
        label: string;
    }> = [
        { id: "themes", label: "Themes" },
        { id: "icon-themes", label: "Icon themes" },
        { id: "languages", label: "Languages" },
        { id: "views", label: "Views" },
        ...(activeTab === "downloads"
            ? [{ id: "games" as const, label: "Games" }]
            : []),
        { id: "tools", label: "Tools" },
        { id: "other", label: "Other" },
    ];
    const categoryOptions = categoryFilters
        .map((filter) => ({
            ...filter,
            count: count(filter.id),
        }))
        .filter((filter) => filter.count > 0);

    return [
        { id: "library", label: "Library", options: libraryOptions },
        ...(categoryOptions.length > 0
            ? [
                  {
                      id: "categories",
                      label: "Categories",
                      options: categoryOptions,
                  },
              ]
            : []),
    ];
};

interface Options {
    folderPath: string | null;
    extensionState: ExtensionState | null;
    onExtensionsChanged: (state: ExtensionState) => void;
    intent: ExtensionsWindowIntent | null;
}

export const useExtensionsBrowser = ({
    folderPath,
    extensionState,
    onExtensionsChanged,
    intent,
}: Options) => {
    const [activeTab, setActiveTabState] = useState<ExtensionTab>(
        intent?.tab ?? "installed",
    );
    const [searchQuery, setSearchQuery] = useState(intent?.query ?? "");
    const [activeFilter, setActiveFilter] = useState<ExtensionFilter>("all");
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [confirmingUninstallId, setConfirmingUninstallId] = useState<
        string | null
    >(null);
    const [message, setMessage] = useState<string | null>(null);
    const [messageTone, setMessageTone] = useState<"info" | "error">("info");
    const [busyAction, setBusyAction] = useState<string | null>(null);
    const [marketplaceState, setMarketplaceState] =
        useState<ExtensionMarketplaceState | null>(null);

    const installedModels = useMemo(
        () =>
            (extensionState?.extensions ?? [])
                .map(summarizeExtension)
                .map(toInstalledListModel),
        [extensionState],
    );
    const allDownloadModels = useMemo(() => {
        const installedById = new Map(
            installedModels.map((model) => [model.id, model]),
        );
        return (marketplaceState?.items ?? []).map((item) => {
            const downloadModel = toDownloadListModel(item);
            const installedModel = installedById.get(item.id);
            if (!installedModel) return downloadModel;
            // Marketplace metadata only carries labels, not resolved theme
            // tokens or icon definitions. Reuse the installed package preview
            // so Downloads cards do not fall back to "preview after install"
            // for packages the user already has installed.
            return {
                ...downloadModel,
                installed: true,
                enabled: installedModel.enabled,
                lifecycle: installedModel.lifecycle,
                themePreviews: installedModel.themePreviews,
                iconThemePreviews: installedModel.iconThemePreviews,
            };
        });
    }, [installedModels, marketplaceState]);

    const filterGroups = useMemo(
        () => createFilterGroups(activeTab, installedModels, allDownloadModels),
        [activeTab, allDownloadModels, installedModels],
    );

    const query = searchQuery.trim().toLowerCase();
    const visibleModels = useMemo(() => {
        const source =
            activeTab === "installed" ? installedModels : allDownloadModels;
        return source.filter(
            (model) =>
                matchesFilter(model, activeFilter) &&
                matchesSearch(
                    query,
                    model.id,
                    model.name,
                    model.publisher,
                    model.description,
                    model.kind,
                    model.keywords.join(" "),
                    model.contributionLabels.join(" "),
                    model.themeLabels.join(" "),
                    model.errors.join(" "),
                ),
        );
    }, [activeFilter, activeTab, allDownloadModels, installedModels, query]);

    const selectedModel = selectedId
        ? (visibleModels.find((model) => model.id === selectedId) ?? null)
        : null;

    const setActionMessage = useCallback((nextMessage: string, ok = true) => {
        setMessage(nextMessage);
        setMessageTone(ok ? "info" : "error");
    }, []);

    useEffect(() => {
        if (!intent) return;
        if (intent.tab) setActiveTabState(intent.tab);
        if (typeof intent.query === "string") setSearchQuery(intent.query);
        setActiveFilter("all");
        setSelectedId(null);
    }, [intent]);

    useEffect(() => {
        setConfirmingUninstallId(null);
    }, [selectedId]);

    const reloadExtensionMarketplace = useCallback(async () => {
        if (!hasMarketplaceApi()) {
            setMarketplaceState({ items: [] });
            setActionMessage(
                "Extension downloads need the latest preload API. Restart Axon after this build so the install command is available.",
                false,
            );
            return;
        }

        try {
            setMarketplaceState(await window.axon.listExtensionMarketplace());
        } catch (err) {
            console.error("failed to load extension marketplace:", err);
            setActionMessage(
                `Failed to load extension downloads. ${getErrorMessage(err)}`,
                false,
            );
        }
    }, [setActionMessage]);

    useEffect(() => {
        if (activeTab === "downloads" && !marketplaceState) {
            void reloadExtensionMarketplace();
        }
    }, [activeTab, marketplaceState, reloadExtensionMarketplace]);

    const setActiveTab = useCallback((tab: ExtensionTab) => {
        setActiveTabState(tab);
        setActiveFilter("all");
        setSelectedId(null);
        setConfirmingUninstallId(null);
    }, []);

    const reloadExtensions = async () => {
        setBusyAction("reload");
        setMessage(null);
        setConfirmingUninstallId(null);
        try {
            const result = await window.axon.reloadExtensions(folderPath);
            onExtensionsChanged(result.state);
            setActionMessage(result.message, result.ok);
            if (activeTab === "downloads") await reloadExtensionMarketplace();
        } catch (err) {
            console.error("failed to reload extensions:", err);
            setActionMessage(
                `Failed to reload extensions. ${getErrorMessage(err)}`,
                false,
            );
        } finally {
            setBusyAction(null);
        }
    };

    const openExtensionsFolder = async () => {
        setBusyAction("folder");
        setMessage(null);
        try {
            const result = await window.axon.openExtensionsFolder(folderPath);
            onExtensionsChanged(result.state);
            setActionMessage(result.message, result.ok);
        } catch (err) {
            console.error("failed to open extensions folder:", err);
            setActionMessage(
                `Failed to open extensions folder. ${getErrorMessage(err)}`,
                false,
            );
        } finally {
            setBusyAction(null);
        }
    };

    const toggleExtension = async (extensionId: string, enabled: boolean) => {
        setBusyAction(extensionId);
        setMessage(null);
        try {
            const result = await window.axon.setExtensionEnabled(
                extensionId,
                enabled,
                folderPath,
            );
            onExtensionsChanged(result.state);
            setActionMessage(result.message, result.ok);
        } catch (err) {
            console.error("failed to update extension state:", err);
            setActionMessage(
                `Failed to update extension. ${getErrorMessage(err)}`,
                false,
            );
        } finally {
            setBusyAction(null);
        }
    };

    const requestUninstall = (extensionId: string | null) => {
        setConfirmingUninstallId((current) =>
            extensionId && current === extensionId ? null : extensionId,
        );
    };

    const uninstallExtension = async (extensionId: string) => {
        setBusyAction(extensionId);
        setMessage(null);
        setConfirmingUninstallId(null);
        try {
            const result = await window.axon.uninstallExtension(
                extensionId,
                folderPath,
            );
            onExtensionsChanged(result.state);
            setActionMessage(result.message, result.ok);
            await reloadExtensionMarketplace();
        } catch (err) {
            console.error("failed to uninstall extension:", err);
            setActionMessage(
                `Failed to uninstall extension. ${getErrorMessage(err)}`,
                false,
            );
        } finally {
            setBusyAction(null);
        }
    };

    const installExtensionPackage = async (extensionId: string) => {
        if (!hasMarketplaceApi()) {
            setActionMessage(
                "Extension downloads need the latest preload API. Restart Axon after this build so the install command is available.",
                false,
            );
            return;
        }

        setBusyAction(`download:${extensionId}`);
        setMessage(null);
        try {
            const result = await window.axon.installExtension(
                extensionId,
                folderPath,
            );
            onExtensionsChanged(result.state);
            setActionMessage(result.message, result.ok);
            await reloadExtensionMarketplace();
        } catch (err) {
            console.error("failed to install extension:", err);
            setActionMessage(
                `Failed to install extension. ${getErrorMessage(err)}`,
                false,
            );
        } finally {
            setBusyAction(null);
        }
    };

    const registry = extensionState?.contributionRegistry;
    const registrySummary: Array<[string, number]> = registry
        ? (
              [
                  ["commands", registry.commands.length],
                  ["themes", registry.themes.length],
                  ["languages", registry.languages.length],
              ] satisfies Array<[string, number]>
          ).filter(([, value]) => value > 0)
        : [];
    const bundledCount = installedModels.filter(
        (model) => model.builtin,
    ).length;
    const userInstalledCount = installedModels.length - bundledCount;
    const remoteItemCount = allDownloadModels.filter(
        (model) => model.sourceLabel === "remote",
    ).length;

    return {
        activeTab,
        setActiveTab,
        searchQuery,
        setSearchQuery,
        activeFilter,
        setActiveFilter,
        filterGroups,
        visibleModels,
        setSelectedId,
        selectedModel,
        marketplaceState,
        reloadExtensionMarketplace,
        busyAction,
        message,
        messageTone,
        confirmingUninstallId,
        requestUninstall,
        reloadExtensions,
        openExtensionsFolder,
        toggleExtension,
        uninstallExtension,
        installExtensionPackage,
        registrySummary,
        bundledCount,
        userInstalledCount,
        remoteItemCount,
        installing:
            selectedModel !== null &&
            busyAction === `download:${selectedModel.id}`,
    };
};
