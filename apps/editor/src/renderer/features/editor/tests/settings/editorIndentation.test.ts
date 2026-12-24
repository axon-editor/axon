/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { afterEach, describe, expect, it } from "vitest";
import * as monaco from "monaco-editor";
import { applyEditorIndentation } from "../../lib/hooks/settings/useEditorIndentationSettings";

const models: monaco.editor.ITextModel[] = [];

const createModel = (content: string) => {
    const model = monaco.editor.createModel(content, "plaintext");
    models.push(model);
    return model;
};

afterEach(() => {
    for (const model of models.splice(0)) {
        if (!model.isDisposed()) model.dispose();
    }
});

describe("editor indentation settings", () => {
    it("uses the file's 2-space indent width for guides in fixed mode", () => {
        const model = createModel(
            "export default function App() {\n" +
                "  return (\n" +
                "    <div>\n" +
                "      <span>hi</span>\n" +
                "    </div>\n" +
                "  );\n" +
                "}\n",
        );

        applyEditorIndentation(model, {
            detectIndentation: false,
            insertSpaces: true,
            tabSize: 4,
        });

        expect(model.getOptions()).toMatchObject({
            tabSize: 4,
            indentSize: 2,
            insertSpaces: true,
        });
    });

    it("keeps tab-indented files on the fixed tab width in fixed mode", () => {
        const model = createModel(
            "package main\n\nfunc main() {\n\tif true {\n\t\treturn\n\t}\n}\n",
        );

        applyEditorIndentation(model, {
            detectIndentation: false,
            insertSpaces: false,
            tabSize: 4,
        });

        expect(model.getOptions()).toMatchObject({
            tabSize: 4,
            indentSize: 4,
            insertSpaces: false,
        });
    });

    it("keeps the fixed spaces choice even when a tab-indented file is open", () => {
        const model = createModel(
            "package main\n\nfunc main() {\n\treturn\n}\n",
        );

        applyEditorIndentation(model, {
            detectIndentation: false,
            insertSpaces: true,
            tabSize: 4,
        });

        expect(model.getOptions()).toMatchObject({
            tabSize: 4,
            indentSize: 4,
            insertSpaces: true,
        });
    });

    it("keeps the fixed tab width for a new unindented document", () => {
        const model = createModel("const value = 1;\n");

        applyEditorIndentation(model, {
            detectIndentation: false,
            insertSpaces: true,
            tabSize: 4,
        });

        expect(model.getOptions()).toMatchObject({
            tabSize: 4,
            indentSize: 4,
            insertSpaces: true,
        });
    });

    it("lets automatic detection choose the file indentation when enabled", () => {
        const model = createModel("function run() {\n  return true;\n}\n");

        applyEditorIndentation(model, {
            detectIndentation: true,
            insertSpaces: true,
            tabSize: 4,
        });

        expect(model.getOptions()).toMatchObject({
            tabSize: 2,
            indentSize: 2,
            insertSpaces: true,
        });
    });
});
