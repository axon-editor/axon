/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect, useRef, useState } from "react";
import { type OnMount } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import { type EditorSettings } from "@axon-editor/shared/core/settings";
import { type VimMode } from "@axon-editor/shared/editor/vim/vimMode";
import {
    isLargeDocumentModel,
    isReducedDocumentModel,
} from "@axon-editor/shared/editor/documents/largeDocument";
import { type GitChange } from "@axon-editor/shared/workspace/git";
import { type ExtensionThemeSyntaxStyle } from "@axon-editor/shared/extensions/extensions";
import { type EditorNavigationTarget } from "../../lib/layout/navigation/navigation";
import { registerAxonTheme } from "@axon-editor/renderer/shared/lib/theme/soraTheme";
import { type ResolvedThemeTokens } from "@axon-editor/renderer/shared/lib/theme/themeTokens";
import {
    createSemanticTokenDecorations,
    installSemanticTokenDecorationStyles,
    RICH_SEMANTIC_DECORATION_LANGUAGES,
} from "@axon-editor/services/lsp/renderer/semanticTokens/decorations/semanticTokenDecorations";
import { onDidUpdateSemanticTokens } from "@axon-editor/services/lsp/renderer/semanticTokens/lsp/lspSemanticTokens";
import EditorBreadcrumbHeader from "../navigation/breadcrumbs/EditorBreadcrumbHeader";
import MonacoEditorSurface from "./MonacoEditorSurface";
import TokenInspectorModal from "../navigation/inspection/TokenInspectorModal";
import {
    getModel,
    detectLanguage,
    markModelDirty,
    refreshModelLanguage,
} from "../../lib/buffer/loading/monacoModels";
import { useEditorFind } from "../../lib/hooks/actions/useEditorFind";
import {
    useJumpToDefinition,
    useSyncDocumentWithLanguageServer,
} from "../../lib/hooks/actions/useEditorLanguageRequests";
import { normalizePath } from "../../lib/formatting/editorDocumentHelpers";
import { isMarkdownFile } from "@axon-builtin-markdown/lib/markdownPreviewTabs";
import { markEditorMounted } from "../../lib/buffer/performance/editorPerformance";
import { type TokenInspectorReport } from "../../lib/inspection/tokenInspector";
import type { LocalHistorySnapshot } from "@axon-editor/shared/editor/history/localHistory";
import { useEditorActions } from "../../lib/hooks/actions/useEditorActions";
import { useTrailingTask } from "../../lib/hooks/persistence/useTrailingTask";
import { useActiveFileServices } from "../../lib/hooks/services/useActiveFileServices";
import { useEditorIndentationSettings } from "../../lib/hooks/settings/useEditorIndentationSettings";
import { useEditorDiskBaseline } from "../../lib/buffer/persistence/useEditorDiskBaseline";
import { useEditorZoomViewport } from "../../lib/hooks/actions/useEditorZoomViewport";
import useGitLineDecorations from "../../lib/git/useGitLineDecorations";
import useGitLineTrace from "../../lib/git/useGitLineTrace";
import { useAxonBufferDocument } from "../../lib/buffer/loading/useAxonBufferDocument";
import { useEditorSave } from "../../lib/hooks/persistence/useEditorSave";
import { useEditorBreakpoints } from "../../lib/hooks/debugging/useEditorBreakpoints";
import { useVimKeybindings } from "../../lib/vim/hooks/useVimKeybindings";
import {
    rememberEditorViewState,
    restoreEditorViewState,
} from "../../lib/buffer/viewState/editorViewState";
import {
    AXON_EDITOR_SAVE_EVENT,
    type EditorSaveEventDetail,
} from "../../lib/buffer/persistence/editorSave";
import { EditorErrorState, EditorLoadingState } from "./EditorDocumentState";
import { useLocalAssetUrl } from "../../../../shared/hooks/useLocalAssetUrl";
import Tooltip from "@axon-editor/renderer/shared/components/primitives/Tooltip";
import { Eye } from "lucide-react";
// A short delay avoids cloning Monaco's view state on every scroll event while
// still keeping the file fallback fresh enough for a split created right after
// the user scrolled.
const VIEW_STATE_SAVE_DELAY_MS = 120;

interface Props {
    paneId: string;
    filePath: string;
    folderPath: string | null;
    visible: boolean;
    onDirtyChange: (path: string, dirty: boolean) => void;
    onOpenFile?: (path: string) => void;
    onSplitFile?: (direction: "right" | "down", filePath: string) => void;
    onRevealInSidebar?: (path: string) => void;
    onOpenMarkdownPreviewTab?: (path: string) => void;
    onOpenNavigationTarget?: (
        target: Omit<EditorNavigationTarget, "id">,
    ) => void;
    onCursorChange: (line: number, col: number) => void;
    onLanguageChange: (lang: string) => void;
    onVimModeChange?: (filePath: string, mode: VimMode) => void;
    editorSettings: EditorSettings;
    languageServicesEnabled: boolean;
    themeSyntax: Record<string, ExtensionThemeSyntaxStyle>;
    themeTokens: ResolvedThemeTokens;
    navigationTarget: EditorNavigationTarget | null;
    gitChanges?: GitChange[];
    isGitRepository?: boolean;
}

export default function SingleEditor({
    paneId,
    filePath,
    folderPath,
    visible,
    onDirtyChange,
    onOpenFile, onSplitFile, onRevealInSidebar,
    onOpenMarkdownPreviewTab,
    onOpenNavigationTarget,
    onCursorChange,
    onLanguageChange,
    onVimModeChange,
    editorSettings,
    languageServicesEnabled,
    themeSyntax,
    themeTokens,
    navigationTarget,
    gitChanges,
    isGitRepository,
}: Props) {
    const [editorReadyNonce, setEditorReadyNonce] = useState(0);
    const [cursorPosition, setCursorPosition] = useState({
        line: 1,
        column: 1,
    });
    const [tokenInspectorReport, setTokenInspectorReport] =
        useState<TokenInspectorReport | null>(null);

    const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
    useEditorBreakpoints(editorRef, filePath, editorReadyNonce);
    const suggestTimerRef = useRef<number | null>(null);
    const lspSyncTimerRef = useRef<number | null>(null);
    const semanticDecorationTimerRef = useRef<number | null>(null);
    const semanticDecorationRetryTimerRef = useRef<number | null>(null);
    const semanticDecorationRetryRef = useRef({ key: "", count: 0 });
    const semanticDecorationRequestRef = useRef(0);
    const semanticDecorationFingerprintRef = useRef("");
    const navigationDecorationsRef =
        useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
    const semanticDecorationsRef =
        useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
    const editorOpenerRef = useRef<monaco.IDisposable | null>(null);
    const modelChangeDisposableRef = useRef<monaco.IDisposable | null>(null);
    const editorListenerDisposablesRef = useRef<monaco.IDisposable[]>([]);
    const restoredViewModelRef = useRef<monaco.editor.ITextModel | null>(null);
    const viewStateSaveTimerRef = useRef<number | null>(null);
    const filePathRef = useRef(filePath);
    const refreshEditorTokensRef = useRef<() => void>(() => undefined);
    // Save view state before the existing unmount cleanup nulls editorRef. This
    // effect is intentionally declared before the other editor cleanup effects so
    // it still sees the live widget during unmount.
    useEffect(() => {
        return () => {
            if (viewStateSaveTimerRef.current !== null) {
                window.clearTimeout(viewStateSaveTimerRef.current);
                viewStateSaveTimerRef.current = null;
            }
            const editor = editorRef.current;
            if (editor) rememberEditorViewState(paneId, filePath, editor);
            modelChangeDisposableRef.current?.dispose();
            modelChangeDisposableRef.current = null;
            editorListenerDisposablesRef.current.forEach((listener) =>
                listener.dispose(),
            );
            editorListenerDisposablesRef.current = [];
            restoredViewModelRef.current = null;
        };
    }, [filePath, paneId]);

    const {
        isModelDirty,
        recordLoadedDiskContent,
        recordSynchronizedDiskContent,
    } = useEditorDiskBaseline({ editorRef, filePathRef, onDirtyChange });
    const {
        error,
        largeDocument,
        liveContent,
        loading,
        readOnly,
        setLargeDocument,
        setLiveContent,
    } = useAxonBufferDocument({
        editorRef,
        filePath,
        filePathRef,
        folderPath,
        onDirtyChange,
        recordLoadedDiskContent,
        recordSynchronizedDiskContent,
        refreshAfterAttachRef: refreshEditorTokensRef,
    });
    const { save: handleSave, saving } = useEditorSave({
        editorRef,
        editorSettings,
        filePathRef,
        folderPath,
        readOnly,
    });
    const trackEditorZoomViewport = useEditorZoomViewport(
        editorRef,
        editorSettings.fontSize,
        editorSettings.lineHeight,
    );
    const isMd = isMarkdownFile(filePath);
    const scheduleLiveContentUpdate = useTrailingTask();
    const scheduleLocalHistorySnapshot = useTrailingTask();
    const editorBackgroundImagePath = editorSettings.backgroundImagePath.trim();
    const editorBackgroundImageUrl = useLocalAssetUrl(
        editorBackgroundImagePath || null,
    );
    const shouldUseTransparentEditorSurface =
        editorSettings.appGlassMode !== "off" ||
        Boolean(editorBackgroundImageUrl);
    const gitChange = gitChanges?.find(
        (change) =>
            normalizePath(change.absolutePath) === normalizePath(filePath),
    );
    const scheduleGitDecorationRefresh = useGitLineDecorations({
        editorRef,
        editorReadyNonce,
        filePath,
        folderPath,
        gitChange,
        loading,
        themeTokens,
    });
    useGitLineTrace({
        editorRef,
        editorReadyNonce,
        enabled: editorSettings.lineTraceEnabled,
        filePath,
        folderPath,
        isRepository: isGitRepository ?? false,
        loading,
        visible,
    });

    const {
        changeFindQuery,
        clearFindDecorations,
        closeFind,
        findIndex,
        findInputRef,
        findMatchCount,
        findOpen,
        findQuery,
        moveFindSelection,
        openFind,
    } = useEditorFind({
        editorRef,
        filePathRef,
        liveContent,
        loading,
        visible,
    });

    const jumpToDefinition = useJumpToDefinition({
        editorRef,
        filePath,
        folderPath,
        onOpenNavigationTarget,
    });

    const syncDocumentWithLanguageServer = useSyncDocumentWithLanguageServer({
        editorRef,
        filePathRef,
        lspSyncTimerRef,
        folderPath,
    });

    const refreshSemanticTokenDecorations = useCallback(async () => {
        const editor = editorRef.current;
        const model = editor?.getModel();
        // The reduced tier keeps Monaco's native coloring and skips the overlay
        // entirely, so returning before the retry bookkeeping also prevents the
        // 2x700ms "rich language" repaint loop from starting on a file that will
        // never produce decorations.
        if (
            !editor ||
            !model ||
            model.isDisposed() ||
            isLargeDocumentModel(model) ||
            isReducedDocumentModel(model)
        ) {
            semanticDecorationsRef.current?.clear();
            return;
        }

        const requestId = (semanticDecorationRequestRef.current += 1);
        const modelVersion = model.getVersionId();
        installSemanticTokenDecorationStyles(themeTokens, themeSyntax);

        try {
            const decorations = await createSemanticTokenDecorations(
                model,
                themeTokens,
                themeSyntax,
            );
            const stillCurrent =
                requestId === semanticDecorationRequestRef.current &&
                editorRef.current === editor &&
                editor.getModel() === model &&
                !model.isDisposed() &&
                model.getVersionId() === modelVersion;
            if (!stillCurrent) return;

            // The decoration stream is a pure function of the model version and the
            // painted theme, so rebroadcasting an identical set every refresh would
            // only churn Monaco's interval tree. Skipping the no-op apply keeps
            // repeated refresh ticks from rewriting tens of thousands of decoration
            // nodes on the main thread.
            const fingerprint = `${model.uri.toString()}::${modelVersion}::${editorSettings.themeId}::${decorations.length}::${Object.keys(themeSyntax).length}`;
            const paintedCollection = semanticDecorationsRef.current;
            if (
                paintedCollection &&
                paintedCollection.length === decorations.length &&
                semanticDecorationFingerprintRef.current === fingerprint
            ) {
                return;
            }
            semanticDecorationFingerprintRef.current = fingerprint;

            // Monaco's built-in semantic theming is not reliable enough in
            // standalone Electron, so Axon owns the last paint step with inline
            // decorations. The token source is still the shared LSP/TextMate pipeline;
            // this collection only turns the resolved semantic selectors into real
            // CSS classes that cannot be skipped by Monaco's semantic theme matcher.
            semanticDecorationsRef.current ??=
                editor.createDecorationsCollection();
            semanticDecorationsRef.current.set(decorations);
            const editorNode = editor.getDomNode();
            if (editorNode) {
                editorNode.dataset.axonThemeId = editorSettings.themeId;
                editorNode.dataset.axonThemeSyntaxCount = String(
                    Object.keys(themeSyntax).length,
                );
                editorNode.dataset.axonSemanticDecorationCount = String(
                    decorations.length,
                );
            }

            const retryKey = `${model.uri.toString()}::${modelVersion}::${editorSettings.themeId}`;
            if (decorations.length > 0) {
                semanticDecorationRetryRef.current = {
                    key: retryKey,
                    count: 0,
                };
                if (semanticDecorationRetryTimerRef.current) {
                    window.clearTimeout(
                        semanticDecorationRetryTimerRef.current,
                    );
                    semanticDecorationRetryTimerRef.current = null;
                }
            } else if (
                RICH_SEMANTIC_DECORATION_LANGUAGES.has(model.getLanguageId()) &&
                semanticDecorationRetryRef.current.key !== retryKey
            ) {
                semanticDecorationRetryRef.current = {
                    key: retryKey,
                    count: 0,
                };
            }

            if (
                decorations.length === 0 &&
                RICH_SEMANTIC_DECORATION_LANGUAGES.has(model.getLanguageId()) &&
                semanticDecorationRetryRef.current.key === retryKey &&
                semanticDecorationRetryRef.current.count < 2 &&
                semanticDecorationRetryTimerRef.current === null
            ) {
                semanticDecorationRetryRef.current.count += 1;
                semanticDecorationRetryTimerRef.current = window.setTimeout(
                    () => {
                        semanticDecorationRetryTimerRef.current = null;
                        void refreshSemanticTokenDecorations();
                    },
                    700,
                );
            }
        } catch (err) {
            console.error("failed to paint semantic token decorations:", err);
            semanticDecorationsRef.current?.clear();
        }
    }, [editorSettings.themeId, themeSyntax, themeTokens]);

    const scheduleSemanticTokenDecorations = useCallback(
        (delayMs = 48) => {
            if (semanticDecorationTimerRef.current) {
                window.clearTimeout(semanticDecorationTimerRef.current);
            }
            semanticDecorationTimerRef.current = window.setTimeout(() => {
                semanticDecorationTimerRef.current = null;
                void refreshSemanticTokenDecorations();
            }, delayMs);
        },
        [refreshSemanticTokenDecorations],
    );

    useEffect(() => {
        const subscription = onDidUpdateSemanticTokens((updatedModel) => {
            if (editorRef.current?.getModel() !== updatedModel) return;
            scheduleSemanticTokenDecorations(0);
        });
        return () => subscription.dispose();
    }, [scheduleSemanticTokenDecorations]);

    useEffect(() => {
        filePathRef.current = filePath;
    }, [filePath]);

    useEffect(() => {
        if (loading || largeDocument || !folderPath) return;
        const model = editorRef.current?.getModel();
        if (!model || model.isDisposed()) return;

        // A baseline makes Local History useful immediately, even before the
        // first edit. Later paused edits are deduplicated by the private store.
        void window.axon
            .createLocalHistorySnapshot(folderPath, filePath, model.getValue())
            .catch((error: unknown) => {
                console.error("failed to seed local history:", error);
            });
    }, [
        editorReadyNonce,
        editorRef,
        filePath,
        folderPath,
        largeDocument,
        loading,
    ]);

    useEffect(() => {
        return () => {
            if (suggestTimerRef.current) {
                window.clearTimeout(suggestTimerRef.current);
                suggestTimerRef.current = null;
            }
            if (lspSyncTimerRef.current) {
                window.clearTimeout(lspSyncTimerRef.current);
                lspSyncTimerRef.current = null;
            }
            if (semanticDecorationTimerRef.current) {
                window.clearTimeout(semanticDecorationTimerRef.current);
                semanticDecorationTimerRef.current = null;
            }
            if (semanticDecorationRetryTimerRef.current) {
                window.clearTimeout(semanticDecorationRetryTimerRef.current);
                semanticDecorationRetryTimerRef.current = null;
            }

            // Monaco decoration collections are tied to the editor widget, not to
            // React's state lifetime. I clear them explicitly when this editor
            // instance unmounts so transient surfaces such as split panes, markdown
            // preview switches, and quick file changes cannot leave stale Git/find
            // overlays attached to the old model. Without this cleanup, repeated
            // edits around the same line can make translucent change colors appear to
            // stack darker than a single added/modified/deleted marker should.
            navigationDecorationsRef.current?.clear();
            semanticDecorationsRef.current?.clear();
            clearFindDecorations();

            editorOpenerRef.current?.dispose();
            editorOpenerRef.current = null;
            editorRef.current = null;
        };
    }, [clearFindDecorations]);

    const revealNavigationTarget = useCallback(
        (target: EditorNavigationTarget) => {
            const editor = editorRef.current;
            if (!editor || target.path !== filePath) return;

            const lineNumber = Math.max(1, target.line);
            const column = Math.max(1, target.column);
            const length = Math.max(1, target.length ?? 1);
            const range = new monaco.Range(
                lineNumber,
                column,
                lineNumber,
                column + length,
            );

            editor.setPosition({ lineNumber, column });
            editor.revealRangeInCenter(range, monaco.editor.ScrollType.Smooth);
            editor.focus();

            // Search navigation should leave a clear visual anchor, but it should not
            // become another permanent editor marker. A decoration collection gives
            // us one replaceable highlight that is removed shortly after the jump.
            navigationDecorationsRef.current ??=
                editor.createDecorationsCollection();
            navigationDecorationsRef.current.set([
                {
                    range,
                    options: {
                        className: "axon-navigation-hit",
                        inlineClassName: "axon-navigation-hit-inline",
                    },
                },
            ]);

            window.setTimeout(() => {
                navigationDecorationsRef.current?.clear();
            }, 1800);
        },
        [filePath],
    );

    const restoreLocalHistory = useCallback(
        (snapshot: LocalHistorySnapshot) => {
            const model = editorRef.current?.getModel();
            if (!model || model.isDisposed()) return;
            model.setValue(snapshot.content);
            editorRef.current?.focus();
        },
        [],
    );

    const visibleAppNotificationsRef = useRef<() => void>(() => {});
    visibleAppNotificationsRef.current = () => {
        onLanguageChange(detectLanguage(filePath));
        onCursorChange(1, 1);
    };
    const refreshSemanticDecorationsRef = useRef<() => void>(() => {});
    refreshSemanticDecorationsRef.current = () => {
        void refreshSemanticTokenDecorations();
    };

    useEffect(() => {
        if (!visible) return;
        registerAxonTheme(
            monaco,
            editorSettings.themeId,
            themeTokens,
            [],
            themeSyntax,
        );
        installSemanticTokenDecorationStyles(themeTokens, themeSyntax);
        refreshSemanticDecorationsRef.current();
        visibleAppNotificationsRef.current();
        // The refresh and shell notifications read the latest render through refs,
        // so this effect intentionally depends only on the values that actually
        // change the painted theme or visibility.
    }, [visible, editorSettings.themeId, themeTokens, themeSyntax]);

    useEffect(() => {
        if (!visible || !navigationTarget || loading) return;
        revealNavigationTarget(navigationTarget);
    }, [
        editorReadyNonce,
        loading,
        navigationTarget,
        revealNavigationTarget,
        visible,
    ]);

    useEffect(() => {
        if (!visible || loading) return;
        // Activating a pane by clicking its tab should behave like clicking into
        // that editor. Waiting one frame lets pane activation state settle before
        // Monaco claims focus, avoiding a focus fight with the tab pointer event.
        const frame = window.requestAnimationFrame(() => {
            editorRef.current?.focus();
        });
        return () => window.cancelAnimationFrame(frame);
    }, [filePath, loading, visible]);

    useEditorIndentationSettings(
        editorRef,
        editorSettings,
        editorReadyNonce,
        loading,
        visible,
    );

    useEditorActions({
        editorRef,
        filePath,
        jumpToDefinition,
        setTokenInspectorReport,
        themeSyntax,
        themeTokens,
        visible,
    });

    useVimKeybindings({
        editorRef, filePath, visible, editorReadyNonce,
        enabled: editorSettings.vimModeEnabled, onModeChange: onVimModeChange,
    });

    // Monaco installs its content-change listener once when the editor widget
    // mounts, but React creates new semantic refresh callbacks whenever the
    // active theme changes. Keeping the current callback behind this stable ref
    // lets both buffer attachment and later keystrokes reach the newest theme
    // tokens. Calling a callback captured by handleEditorMount would otherwise
    // repaint the shared semantic stylesheet with whichever theme was active
    // when this editor first opened.
    refreshEditorTokensRef.current = () => {
        scheduleSemanticTokenDecorations();
    };

    useEffect(() => {
        return () => {
            navigationDecorationsRef.current?.clear();
            navigationDecorationsRef.current = null;
            semanticDecorationsRef.current?.clear();
            semanticDecorationsRef.current = null;
            editorOpenerRef.current?.dispose();
            editorOpenerRef.current = null;
            if (suggestTimerRef.current) {
                window.clearTimeout(suggestTimerRef.current);
                suggestTimerRef.current = null;
            }
            if (lspSyncTimerRef.current) {
                window.clearTimeout(lspSyncTimerRef.current);
                lspSyncTimerRef.current = null;
            }
            if (semanticDecorationTimerRef.current) {
                window.clearTimeout(semanticDecorationTimerRef.current);
                semanticDecorationTimerRef.current = null;
            }
            if (semanticDecorationRetryTimerRef.current) {
                window.clearTimeout(semanticDecorationRetryTimerRef.current);
                semanticDecorationRetryTimerRef.current = null;
            }
        };
    }, [filePath]);

    useActiveFileServices({
        enabled: languageServicesEnabled,
        filePath,
        folderPath,
        loading,
        syncDocument: syncDocumentWithLanguageServer,
        visible,
    });

    useEffect(() => {
        const handleMenuSave = (event: Event) => {
            const saveEvent = event as CustomEvent<EditorSaveEventDetail>;
            if (saveEvent.detail?.path !== filePathRef.current) return;
            if (!visible) return;
            if (saveEvent.defaultPrevented) return;
            const model = editorRef.current?.getModel();
            if (!model || model.isDisposed()) return;

            // preventDefault is an acknowledgement to the app shell, not browser UI
            // suppression. It tells the dispatcher that this visible editor owns view
            // restoration and queued format-on-save for the shared model.
            saveEvent.preventDefault();
            void handleSave();
        };

        window.addEventListener(AXON_EDITOR_SAVE_EVENT, handleMenuSave);
        return () =>
            window.removeEventListener(AXON_EDITOR_SAVE_EVENT, handleMenuSave);
    }, [handleSave, visible]);

    // Restore only once per attached model. The same handler runs from the
    // mount path and from Monaco's model change event because the buffer loader
    // may attach a model asynchronously after the editor widget mounts.
    const restoreViewStateForModel = useCallback(
        (editor: monaco.editor.IStandaloneCodeEditor) => {
            const model = editor.getModel();
            if (!model || model.isDisposed()) return;
            if (restoredViewModelRef.current === model) return;
            restoredViewModelRef.current = model;
            restoreEditorViewState(paneId, filePath, editor);
        },
        [filePath, paneId],
    );

    const scheduleViewStateSave = useCallback(
        (editor: monaco.editor.IStandaloneCodeEditor) => {
            if (viewStateSaveTimerRef.current !== null) {
                window.clearTimeout(viewStateSaveTimerRef.current);
            }
            viewStateSaveTimerRef.current = window.setTimeout(() => {
                viewStateSaveTimerRef.current = null;
                if (editorRef.current !== editor) return;
                rememberEditorViewState(paneId, filePath, editor);
            }, VIEW_STATE_SAVE_DELAY_MS);
        },
        [filePath, paneId],
    );

    const handleEditorMount: OnMount = (editor) => {
        editorRef.current = editor;
        setEditorReadyNonce((nonce) => nonce + 1);
        markEditorMounted(filePath);
        trackEditorZoomViewport(editor);

        // Re-restore when the buffer loader swaps in a newly acquired model. The
        // frame boundary lets the setModel call finish before Monaco measures the
        // restored scroll position.
        modelChangeDisposableRef.current?.dispose();
        modelChangeDisposableRef.current = editor.onDidChangeModel(() => {
            restoredViewModelRef.current = null;
            window.requestAnimationFrame(() => {
                if (editorRef.current === editor)
                    restoreViewStateForModel(editor);
            });
        });
        editorListenerDisposablesRef.current.forEach((listener) =>
            listener.dispose(),
        );
        editorListenerDisposablesRef.current = [
            editor.onDidScrollChange(() => scheduleViewStateSave(editor)),
        ];

        registerAxonTheme(
            monaco,
            editorSettings.themeId,
            themeTokens,
            [],
            themeSyntax,
        );
        installSemanticTokenDecorationStyles(themeTokens, themeSyntax);

        // only attach model if it already exists from a previous readFile call
        // if readFile hasn't resolved yet it will call editor.setModel when it does
        const model = getModel(filePath);
        if (model && !model.isDisposed()) {
            editor.setModel(model);
        }
        restoreViewStateForModel(editor);

        editorOpenerRef.current?.dispose();
        editorOpenerRef.current = monaco.editor.registerEditorOpener({
            openCodeEditor: (_source, resource, selectionOrPosition) => {
                if (resource.scheme !== "file") return false;

                const targetPath = resource.fsPath;
                const line =
                    selectionOrPosition &&
                    "startLineNumber" in selectionOrPosition
                        ? selectionOrPosition.startLineNumber
                        : selectionOrPosition &&
                            "lineNumber" in selectionOrPosition
                          ? selectionOrPosition.lineNumber
                          : 1;
                const column =
                    selectionOrPosition && "startColumn" in selectionOrPosition
                        ? selectionOrPosition.startColumn
                        : selectionOrPosition && "column" in selectionOrPosition
                          ? selectionOrPosition.column
                          : 1;
                const length =
                    selectionOrPosition && "endColumn" in selectionOrPosition
                        ? Math.max(1, selectionOrPosition.endColumn - column)
                        : 1;

                // Monaco knows how to ask for "open this definition resource", but it
                // does not know Axon's tab and pane model. I do not require `source` to
                // be this exact editor because peek/definition widgets can forward the
                // open request from a Monaco-owned surface. If I reject that first
                // request, the user has to click the definition popup manually before
                // Axon has a warmed model, which makes jump-to-definition feel broken.
                if (onOpenNavigationTarget) {
                    onOpenNavigationTarget({
                        path: targetPath,
                        line,
                        column,
                        length,
                    });
                } else {
                    onOpenFile?.(targetPath);
                }
                return true;
            },
        });

        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyF, () =>
            openFind(),
        );

        editor.onMouseDown((event) => {
            const browserEvent = event.event.browserEvent;
            const position = event.target.position;
            if (!position) return;
            if (
                event.target.type !== monaco.editor.MouseTargetType.CONTENT_TEXT
            ) {
                return;
            }
            if (!(browserEvent.metaKey || browserEvent.ctrlKey)) return;

            // Monaco's built-in modifier-click path prefers its peek widget for some
            // cross-file results. Axon owns tabs and panes, so an actual modifier
            // click should go through the same direct LSP jump path as F12 instead of
            // leaving the user in an intermediate peek surface. I only intercept the
            // real click path here; the normal definition provider still returns
            // locations so Monaco can show link styling while the modifier is held.
            event.event.preventDefault();
            event.event.stopPropagation();
            editor.setPosition(position);
            void jumpToDefinition();
        });

        editor.onDidChangeModelContent((event) => {
            const model = editor.getModel();
            if (!model || model.isDisposed()) return;
            const isLargeDocument = isLargeDocumentModel(model);
            refreshModelLanguage(filePath, model);
            setLargeDocument(isLargeDocument);
            // Monaco owns the live text; React only needs a snapshot for secondary
            // state. Copying the complete buffer on every keystroke made long files
            // pay an O(document size) cost before Monaco could paint the typed text. A
            // trailing read keeps previews and breadcrumbs current without blocking
            // the input event itself.
            if (isLargeDocument) {
                setLiveContent((current) => (current ? "" : current));
            } else {
                scheduleLiveContentUpdate(() => {
                    if (!model.isDisposed() && editor.getModel() === model) {
                        setLiveContent(model.getValue());
                    }
                }, 240);
            }
            const dirty = isModelDirty(model);
            markModelDirty(filePath, dirty);
            onDirtyChange(filePath, dirty);
            if (!isLargeDocument && folderPath) {
                scheduleLocalHistorySnapshot(() => {
                    if (!model.isDisposed()) {
                        void window.axon
                            .createLocalHistorySnapshot(
                                folderPath,
                                filePath,
                                model.getValue(),
                            )
                            .catch((error: unknown) => {
                                console.error(
                                    "failed to save local history:",
                                    error,
                                );
                            });
                    }
                }, 1500);
            }
            if (!isLargeDocument) {
                syncDocumentWithLanguageServer();
                refreshEditorTokensRef.current();
            }
            // Git gutter markers are positional feedback for the line being edited,
            // so they should not inherit the longer semantic-color delay used by large
            // documents. The diff implementation is already bounded and the hook
            // coalesces typing bursts before repainting.
            if (!isLargeDocument) scheduleGitDecorationRefresh();

            const position = editor.getPosition();
            if (!position) return;

            const languageId = model.getLanguageId();
            const insertedSuggestCharacter = event.changes.some((change) =>
                /[A-Za-z<]/.test(change.text),
            );
            const currentWord = model.getWordUntilPosition(position).word;
            const canSuggestWebCode =
                languageId === "html" ||
                languageId === "javascript" ||
                languageId === "javascriptreact" ||
                languageId === "typescript" ||
                languageId === "typescriptreact";

            if (!canSuggestWebCode || !insertedSuggestCharacter) return;
            if (
                currentWord.length === 0 &&
                !event.changes.some((change) => change.text.includes("<"))
            ) {
                return;
            }

            // Monaco normally opens quick suggestions on its own, but Electron/Vite
            // timing plus custom providers can make that feel inconsistent. This
            // small debounce explicitly opens the suggest widget for web languages
            // after normal typing, which is the behavior users expect when they type
            // common tags like `div` in HTML or JSX/TSX.
            if (suggestTimerRef.current) {
                window.clearTimeout(suggestTimerRef.current);
            }
            suggestTimerRef.current = window.setTimeout(() => {
                editor.trigger("axon", "editor.action.triggerSuggest", {});
            }, 20);
        });

        editor.onDidChangeCursorPosition((e) => {
            setCursorPosition({
                line: e.position.lineNumber,
                column: e.position.column,
            });
            scheduleViewStateSave(editor);
            if (visible) {
                onCursorChange(e.position.lineNumber, e.position.column);
            }
        });

        onLanguageChange(detectLanguage(filePath));
        void refreshSemanticTokenDecorations();
    };

    if (error) {
        return <EditorErrorState error={error} filePath={filePath} />;
    }

    if (loading) {
        return <EditorLoadingState />;
    }

    const breadcrumbNode = editorSettings.breadcrumbsEnabled && (
        <EditorBreadcrumbHeader
            cursorLine={cursorPosition.line}
            editorRef={editorRef}
            filePath={filePath}
            folderPath={folderPath}
            largeDocument={largeDocument}
            liveContent={liveContent}
            onRestoreContent={(content) =>
                restoreLocalHistory({
                    id: "restored",
                    filePath,
                    content,
                    createdAt: new Date().toISOString(),
                })
            }
            onOpenFile={onOpenFile}
            onSplitFile={onSplitFile}
            onRevealInSidebar={onRevealInSidebar}
            editorSettings={editorSettings}
            themeSyntax={themeSyntax}
            themeTokens={themeTokens}
        />
    );

    const editorNode = (
        <div
            className="grid h-full min-h-0 min-w-0 flex-1 grid-rows-[auto_minmax(0,1fr)] overflow-hidden"
            data-axon-editor-path={filePath}
        >
            {breadcrumbNode}
            <div
                className="row-start-2 min-h-0 overflow-hidden"
                data-axon-editor-viewport="true"
            >
                <MonacoEditorSurface
                    editorBackgroundImageFit={editorSettings.backgroundImageFit}
                    editorBackgroundImageUrl={editorBackgroundImageUrl || null}
                    editorSettings={editorSettings}
                    findIndex={findIndex}
                    findInputRef={findInputRef}
                    findMatchCount={findMatchCount}
                    findOpen={findOpen}
                    findQuery={findQuery}
                    largeDocument={largeDocument}
                    modelUri={monaco.Uri.file(filePath).toString()}
                    saving={saving}
                    readOnly={readOnly}
                    shouldUseTransparentEditorSurface={
                        shouldUseTransparentEditorSurface
                    }
                    themeSyntax={themeSyntax}
                    themeTokens={themeTokens}
                    onChangeFindQuery={changeFindQuery}
                    onCloseFind={closeFind}
                    onMount={handleEditorMount}
                    onMoveFindSelection={moveFindSelection}
                />
            </div>
        </div>
    );

    return (
        <div className="w-full h-full flex flex-col">
            {tokenInspectorReport && (
                <TokenInspectorModal
                    report={tokenInspectorReport}
                    onClose={() => setTokenInspectorReport(null)}
                />
            )}
            {isMd && (
                <div className="flex items-center justify-end gap-1 border-b border-[var(--axon-panel-border)] bg-[var(--axon-toolbar-background)] px-3 py-1">
                    <Tooltip label="Preview" side="bottom">
                        <button
                            type="button"
                            onClick={() => onOpenMarkdownPreviewTab?.(filePath)}
                            aria-label="Preview"
                            className="cursor-pointer rounded p-1 text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                        >
                            <Eye size={13} />
                        </button>
                    </Tooltip>
                </div>
            )}

            {editorNode}
        </div>
    );
}
