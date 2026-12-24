/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useRef, useState, type RefObject } from "react";
import * as monaco from "monaco-editor";

const breakpointDecoration = {
    glyphMarginClassName: "axon-editor-breakpoint-glyph",
    glyphMarginHoverMessage: { value: "Toggle breakpoint" },
};
const breakpointsByFile = new Map<string, number[]>();

export function useEditorBreakpoints(
    editorRef: RefObject<monaco.editor.IStandaloneCodeEditor | null>,
    filePath: string,
    editorReadyNonce: number,
) {
    const [lines, setLines] = useState<number[]>(
        () => breakpointsByFile.get(filePath) ?? [],
    );
    const linesRef = useRef(lines);
    const decorationsRef =
        useRef<monaco.editor.IEditorDecorationsCollection | null>(null);

    useEffect(() => {
        linesRef.current = lines;
    }, [lines]);

    useEffect(() => {
        const editor = editorRef.current;
        if (!editor || !editorReadyNonce) return;

        const model = editor.getModel();
        if (!model) return;

        const applyDecorations = (nextLines: number[]) => {
            decorationsRef.current?.clear();
            decorationsRef.current = editor.createDecorationsCollection(
                nextLines.map((lineNumber) => ({
                    range: new monaco.Range(lineNumber, 1, lineNumber, 1),
                    options: breakpointDecoration,
                })),
            );
        };

        applyDecorations(linesRef.current);
        const mouseDownDisposable = editor.onMouseDown((event) => {
            if (
                event.target.type !==
                monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN
            ) {
                return;
            }
            const lineNumber = event.target.position?.lineNumber;
            if (!lineNumber) return;

            setLines((current) => {
                const next = current.includes(lineNumber)
                    ? current.filter((line) => line !== lineNumber)
                    : [...current, lineNumber].sort((a, b) => a - b);
                breakpointsByFile.set(filePath, next);
                applyDecorations(next);
                window.dispatchEvent(
                    new CustomEvent("axon:debugBreakpointChanged", {
                        detail: {
                            filePath,
                            lineNumber,
                            enabled: next.includes(lineNumber),
                        },
                    }),
                );
                return next;
            });
        });

        return () => {
            mouseDownDisposable.dispose();
            decorationsRef.current?.clear();
            decorationsRef.current = null;
        };
    }, [editorReadyNonce, editorRef, filePath]);

    return lines;
}
