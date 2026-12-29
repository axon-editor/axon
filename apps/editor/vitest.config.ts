/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";

const workspaceRoot = path.resolve(__dirname, "..", "..");
const editorNodeModules = path.resolve(__dirname, "node_modules");
const workspaceNodeModules = path.resolve(workspaceRoot, "node_modules");

function dependencyPath(...segments: string[]) {
    const editorPath = path.resolve(editorNodeModules, ...segments);
    if (fs.existsSync(editorPath)) return editorPath;

    // npm may install a workspace dependency beside the app or hoist it to the
    // repository root as peer constraints change. Vitest resolves explicit
    // aliases before Node can perform that parent-directory lookup, so the test
    // configuration must support both valid npm layouts just like Vite does.
    return path.resolve(workspaceNodeModules, ...segments);
}

export default defineConfig({
    resolve: {
        alias: {
            "@axon-editor": path.resolve(__dirname, "src"),
            "@axon-builtin-code-snapshot": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "code-snapshot",
                "workbench",
            ),
            "@axon-builtin-markdown": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "markdown",
                "workbench",
            ),
            "@axon-builtin-html-preview": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "html-preview",
                "workbench",
            ),
            "@axon-builtin-problems": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "problems",
                "workbench",
            ),
            "@axon-builtin-settings": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "settings",
                "workbench",
            ),
            "@axon-builtin-git": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "git",
                "workbench",
            ),
            "@axon-builtin-planning": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "planning",
                "workbench",
            ),
            "@axon-builtin-media-preview": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "media-preview",
                "workbench",
            ),
            "@axon-builtin-pdf-preview": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "pdf-preview",
                "workbench",
            ),
            "@axon-builtin-terminal": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "terminal",
                "workbench",
            ),
            "@axon-builtin-spotify": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "spotify",
                "workbench",
            ),
            "@dnd-kit/core": dependencyPath(
                "@dnd-kit",
                "core",
                "dist",
                "core.esm.js",
            ),
            "@dnd-kit/sortable": dependencyPath(
                "@dnd-kit",
                "sortable",
                "dist",
                "sortable.esm.js",
            ),
            "@dnd-kit/utilities": dependencyPath(
                "@dnd-kit",
                "utilities",
                "dist",
                "utilities.esm.js",
            ),
            "@xterm/addon-fit": dependencyPath("@xterm", "addon-fit"),
            "@xterm/addon-web-links": dependencyPath(
                "@xterm",
                "addon-web-links",
            ),
            "@xterm/addon-webgl": dependencyPath("@xterm", "addon-webgl"),
            "@xterm/xterm": dependencyPath("@xterm", "xterm"),
            "monaco-editor/esm/vs/languages/definitions": dependencyPath(
                "monaco-editor",
                "esm",
                "vs",
                "languages",
                "definitions",
            ),
            "monaco-editor": dependencyPath(
                "monaco-editor",
                "esm",
                "vs",
                "editor",
                "editor.api.js",
            ),
            "lucide-react": dependencyPath("lucide-react"),
            "react-markdown": dependencyPath("react-markdown", "index.js"),
            "rehype-raw": dependencyPath("rehype-raw", "index.js"),
            "remark-gfm": dependencyPath("remark-gfm", "index.js"),
        },
    },
    test: {
        environment: "jsdom",
        setupFiles: [path.resolve(__dirname, "test", "setup.ts")],
        include: [
            "src/**/*.test.{ts,tsx}",
            "../../extensions/builtin/agent/workbench/**/*.test.{ts,tsx}",
            "../../extensions/builtin/markdown/workbench/**/*.test.{ts,tsx}",
            "../../extensions/builtin/pdf-preview/workbench/**/*.test.{ts,tsx}",
            "../../extensions/builtin/planning/workbench/**/*.test.{ts,tsx}",
            "../../extensions/builtin/spotify/workbench/**/*.test.{ts,tsx}",
        ],
        restoreMocks: true,
    },
});
