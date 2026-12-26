/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { fileURLToPath } from "node:url";
import path from "node:path";
import { build } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const editorRoot = path.resolve(__dirname, "..", "..");
const outDir = path.join(editorRoot, "dist", "preload");

// Each entry is loaded by Electron as a sandboxed preload script, whose
// require() only resolves electron and a few Node built-ins. A tsc-emitted
// require("./...") between preload modules throws "module not found" and
// takes the whole window.axon bridge down with it, so every entry is
// bundled into one file and electron stays the only external.
const preloadEntries = {
    index: "src/preload/index.ts",
    settings: "src/preload/settings.ts",
    extensionsWindow: "src/preload/extensionsWindow.ts",
    terminal: "src/preload/terminal.ts",
    "about/index": "src/preload/about/index.ts",
};

await build({
    configFile: false,
    logLevel: "warn",
    root: editorRoot,
    // Renderer public/ boot scripts would otherwise be copied into the
    // preload output where Electron never loads them.
    publicDir: false,
    build: {
        outDir,
        emptyOutDir: true,
        target: "es2022",
        minify: false,
        sourcemap: false,
        lib: {
            entry: Object.fromEntries(
                Object.entries(preloadEntries).map(([name, file]) => [
                    name,
                    path.join(editorRoot, file),
                ]),
            ),
            formats: ["cjs"],
            fileName: (_format, entryName) => `${entryName}.js`,
        },
        rollupOptions: {
            // Electron injects require("electron") through the preload context;
            // bundling it would try to resolve a module that is not on disk.
            external: ["electron"],
        },
    },
});
