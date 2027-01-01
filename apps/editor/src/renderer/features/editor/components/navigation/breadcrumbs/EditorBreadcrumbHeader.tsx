/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useMemo, useState, type RefObject } from "react";
import * as monaco from "monaco-editor";
import { collectFileSymbols } from "@axon-editor/renderer/features/sidebar/files/lib/icons/fileSymbols";
import EditorBreadcrumbs from "./EditorBreadcrumbs";
import { buildBreadcrumbPathItems } from "./path/model/breadcrumbPath";
import type { EditorSettings } from "@axon-editor/shared/core/settings";
import type { ExtensionThemeSyntaxStyle } from "@axon-editor/shared/extensions/extensions";
import type { ResolvedThemeTokens } from "@axon-editor/renderer/shared/lib/theme/themeTokens";

interface Props {
    cursorLine: number;
    editorRef: RefObject<monaco.editor.IStandaloneCodeEditor | null>;
    filePath: string;
    folderPath: string | null;
    largeDocument: boolean;
    liveContent: string;
    onRestoreContent: (content: string) => void;
    onOpenFile?: (path: string) => void;
    onSplitFile?: (
        direction: "right" | "down",
        filePath: string,
    ) => void;
    onRevealInSidebar?: (path: string) => void;
    editorSettings: EditorSettings;
    themeSyntax: Record<string, ExtensionThemeSyntaxStyle>;
    themeTokens: ResolvedThemeTokens;
}

export default function EditorBreadcrumbHeader({
    cursorLine,
    editorRef,
    filePath,
    folderPath,
    largeDocument,
    liveContent,
    onRestoreContent,
    onOpenFile,
    onSplitFile,
    onRevealInSidebar,
    editorSettings,
    themeSyntax,
    themeTokens,
}: Props) {
    const [open, setOpen] = useState(false);
    const breadcrumbItems = useMemo(
        () => buildBreadcrumbPathItems(filePath, folderPath),
        [filePath, folderPath],
    );
    const breadcrumbSegments = useMemo(
        () => breadcrumbItems.map((item) => item.name).slice(-4),
        [breadcrumbItems],
    );
    const symbols = useMemo(
        () => (largeDocument ? [] : collectFileSymbols(liveContent)),
        [largeDocument, liveContent],
    );
    const activeSymbol = [...symbols]
        .reverse()
        .find((symbol) => symbol.line <= cursorLine);

    const jumpToSymbol = useCallback(
        (symbol: { line: number; column: number }) => {
            setOpen(false);
            const editor = editorRef.current;
            if (!editor) return;
            const position = {
                lineNumber: Math.max(1, symbol.line),
                column: Math.max(1, symbol.column),
            };
            editor.setPosition(position);
            editor.revealPositionInCenter(
                position,
                monaco.editor.ScrollType.Smooth,
            );
            editor.focus();
        },
        [editorRef],
    );

    return (
        <EditorBreadcrumbs
            activeSymbol={activeSymbol}
            breadcrumbItems={breadcrumbItems}
            breadcrumbSegments={breadcrumbSegments}
            filePath={filePath}
            folderPath={folderPath}
            open={open}
            symbols={symbols}
            onSelectSymbol={jumpToSymbol}
            onToggleOpen={() => setOpen((current) => !current)}
            onClose={() => setOpen(false)}
            onRestoreContent={onRestoreContent}
            onOpenFile={onOpenFile}
            onSplitFile={onSplitFile}
            onRevealInSidebar={onRevealInSidebar}
            currentContent={liveContent}
            editorSettings={editorSettings}
            themeSyntax={themeSyntax}
            themeTokens={themeTokens}
        />
    );
}
