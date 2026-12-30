/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useMemo, useState } from "react";
import { getWorkspaceTrustState } from "../../../../renderer/features/sidebar";
import { isDiagnosticInWorkspace } from "@axon-builtin-problems/lib/diagnosticCache";
import { getModel } from "../../../../renderer/features/editor/lib/buffer/loading/monacoModels";
import { collectFileSymbols } from "../../../../renderer/features/sidebar/files/lib/icons/fileSymbols";
import {
    createThemeCssVariables,
    resolveThemeTokens,
} from "../../../../renderer/shared/lib/theme/themeTokens";
import { resolveActiveTheme } from "../../../../renderer/shared/themes";
import type { FileSymbol } from "../../../../renderer/features/sidebar/files/lib/icons/fileSymbols";
import { getEnabledExtensionThemes } from "../../../../shared/extensions/extensions";
import { createGlassThemeCssVariables } from "../glass/glassTheme";
import { useNativeGlassSurface } from "../../../../renderer/shared/lib/glass/useNativeGlassSurface";
import { useWorkspaceContext } from "../workspace/context/useWorkspaceContext";
import { useActiveIconTheme } from "../iconTheme/useActiveIconTheme";
import { type EditorDiagnostic } from "../../../../shared/editor/language/diagnostics/diagnostics";
import { type ExtensionState } from "../../../../shared/extensions/extensions";
import { type GitStatusResult } from "../../../../shared/workspace/git";
import { type AxonSettings } from "../../../../shared/core/settings";
import { type Layout } from "../../../../renderer/features/editor/lib/layout/types";

interface AppDerivedStateOptions {
    extensionState: ExtensionState | null;
    folderPath: string | null;
    gitStatus: GitStatusResult | null;
    layout: Layout;
    lspDiagnosticsByFile: Record<string, EditorDiagnostic[]>;
    monacoDiagnostics: EditorDiagnostic[];
    projectDiagnostics: EditorDiagnostic[];
    settings: AxonSettings;
    settingsHydrated: boolean;
    workspaceTrustNonce: number;
}

export function useAppDerivedState({
    extensionState,
    folderPath,
    gitStatus,
    layout,
    lspDiagnosticsByFile,
    monacoDiagnostics,
    projectDiagnostics,
    settings,
    settingsHydrated,
    workspaceTrustNonce: _workspaceTrustNonce,
}: AppDerivedStateOptions) {
    const activePane = layout.panes.find(
        (pane) => pane.id === layout.activePaneId,
    );
    const workspaceTrusted = getWorkspaceTrustState(folderPath) !== false;

    const extensionThemes = useMemo(
        () => getEnabledExtensionThemes(extensionState),
        [extensionState],
    );
    useActiveIconTheme({
        extensionState,
        iconThemeId: settings.editor.iconThemeId,
    });
    const activeTheme = useMemo(
        () => resolveActiveTheme(settings.editor.themeId, extensionThemes),
        [extensionThemes, settings.editor.themeId],
    );
    const themeTokens = useMemo(
        () => resolveThemeTokens(settings, extensionThemes),
        [extensionThemes, settings],
    );
    const themeSyntax = activeTheme.syntax;
    const terminalColors = useMemo(
        () => ({ ...activeTheme.monaco, ...activeTheme.terminal }),
        [activeTheme],
    );
    const themeAppearance = activeTheme.appearance;
    const themeCssVariables = useMemo(
        () => createThemeCssVariables(themeTokens, themeAppearance),
        [themeAppearance, themeTokens],
    );
    const appThemeCssVariables = useMemo(() => {
        if (settings.editor.appGlassMode === "off") return themeCssVariables;

        return createGlassThemeCssVariables(
            themeCssVariables,
            themeTokens,
            themeAppearance,
            settings.editor.appBackgroundOpacity,
            settings.editor.appBackgroundBlur,
        );
    }, [
        settings.editor.appBackgroundBlur,
        settings.editor.appBackgroundOpacity,
        settings.editor.appGlassMode,
        themeAppearance,
        themeCssVariables,
        themeTokens,
    ]);

    useNativeGlassSurface(
        // DEFAULT_SETTINGS is an opaque window, so sending its Glass mode before
        // hydration would tear down the native material that main already
        // applied from the boot cache for a new window. Wait for the real
        // settings before touching the native surface.
        settingsHydrated ? settings.editor.appGlassMode : null,
        themeTokens.background,
        themeAppearance,
    );

    useEffect(() => {
        const roots = [document.documentElement, document.body].filter(Boolean);
        const variableEntries = Object.entries(appThemeCssVariables).filter(
            (entry): entry is [string, string] =>
                entry[0].startsWith("--axon-") && typeof entry[1] === "string",
        );

        // Some UI pieces, such as tab context menus and command-style popups, are
        // mounted into document.body with React portals so they can escape clipped
        // editor panes. Those nodes do not inherit CSS variables from the Axon app
        // container, so I mirror the resolved theme variables onto the document
        // roots. Without this bridge, dark themes can render portal menus with
        // browser-default black text, transparent backgrounds, and unreadable
        // borders even though the in-tree editor chrome is themed correctly.
        roots.forEach((root) => {
            variableEntries.forEach(([name, value]) => {
                root.style.setProperty(name, value);
            });
        });

        return () => {
            roots.forEach((root) => {
                variableEntries.forEach(([name]) => {
                    root.style.removeProperty(name);
                });
            });
        };
    }, [appThemeCssVariables]);

    const diagnostics = useMemo(() => {
        const mergedDiagnostics = [
            ...projectDiagnostics,
            ...monacoDiagnostics,
            ...Object.values(lspDiagnosticsByFile).flat(),
        ].filter((diagnostic) =>
            isDiagnosticInWorkspace(diagnostic, folderPath),
        );
        const seenDiagnostics = new Set<string>();

        return mergedDiagnostics.filter((diagnostic) => {
            const key = [
                diagnostic.path,
                diagnostic.line,
                diagnostic.column,
                diagnostic.endLine ?? diagnostic.line,
                diagnostic.endColumn ?? diagnostic.column,
                diagnostic.severity,
                diagnostic.message,
            ].join("\u0000");

            if (seenDiagnostics.has(key)) return false;
            seenDiagnostics.add(key);
            return true;
        });
    }, [
        folderPath,
        lspDiagnosticsByFile,
        monacoDiagnostics,
        projectDiagnostics,
    ]);

    const diagnosticCounts = useMemo(
        () =>
            diagnostics.reduce(
                (counts, diagnostic) => {
                    counts.total += 1;
                    counts[diagnostic.severity] += 1;
                    return counts;
                },
                { total: 0, error: 0, warning: 0, info: 0, hint: 0 },
            ),
        [diagnostics],
    );

    const openFilePaths = useMemo(
        () =>
            Array.from(new Set(layout.panes.flatMap((pane) => pane.openTabs))),
        [layout.panes],
    );
    const { context: workspaceContext, workspaceIndex } = useWorkspaceContext({
        diagnosticsCount: diagnostics.length,
        folderPath,
        gitStatus,
        openFilePaths,
    });

    const activeFile = activePane?.activeFile ?? null;
    const [modelContentVersion, setModelContentVersion] = useState(0);
    useEffect(() => {
        const model = activeFile ? getModel(activeFile) : null;
        if (!model || model.isDisposed()) {
            setModelContentVersion((version) => version + 1);
            return;
        }
        const contentSubscription = model.onDidChangeContent(() => {
            setModelContentVersion((version) => version + 1);
        });
        setModelContentVersion((version) => version + 1);
        return () => contentSubscription.dispose();
    }, [activeFile]);

    // Symbol navigation and buffer previews only need to react to the active
    // file's text, not to every unrelated workbench render. Computing them from
    // the model content version keeps those whole-file scans and copies off the
    // hot path that previously re-ran the IIFE on every AxonApp render.
    const activeFileSymbols = useMemo<FileSymbol[]>(() => {
        if (!activeFile) return [];
        const model = getModel(activeFile);
        if (!model || model.isDisposed()) return [];
        void modelContentVersion;
        return collectFileSymbols(model.getValue());
    }, [activeFile, modelContentVersion]);

    const activeFileContent = useMemo(() => {
        if (!activeFile) return "";
        const model = getModel(activeFile);
        if (!model || model.isDisposed()) return "";
        void modelContentVersion;
        return model.getValue();
    }, [activeFile, modelContentVersion]);

    const gitChangeCount = gitStatus?.changes.length ?? 0;
    const deletedFiles = useMemo(() => {
        return new Set(
            (gitStatus?.changes ?? [])
                .filter(
                    (change) =>
                        change.worktreeState === "deleted" ||
                        change.indexState === "deleted",
                )
                .map((change) => change.absolutePath),
        );
    }, [gitStatus?.changes]);

    return {
        activeFileContent,
        activeFileSymbols,
        activePane,
        activeThemeId: activeTheme.id,
        appThemeCssVariables,
        deletedFiles,
        diagnosticCounts,
        diagnostics,
        extensionThemes,
        gitChangeCount,
        terminalColors,
        themeSyntax,
        themeTokens,
        workspaceTrusted,
        workspaceContext,
        workspaceIndex,
    };
}
