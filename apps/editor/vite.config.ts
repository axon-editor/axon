/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "fs";
import path from "path";

const workspaceRoot = path.resolve(__dirname, "..", "..");
const editorNodeModules = path.resolve(__dirname, "node_modules");
const workspaceNodeModules = path.resolve(workspaceRoot, "node_modules");

// build:renderer runs this config several times. The editor build (default)
// is the full app; the settings build (AXON_BUILD_ENTRY=settings), terminal
// build (AXON_BUILD_ENTRY=terminal), and about build (AXON_BUILD_ENTRY=about)
// each produce an isolated, editor-free bundle by running an extra Vite pass on
// their html file and folding the chunks into the same dist/renderer folder.
// Doing this as independent passes (instead of one multi-page input) is what
// keeps Monaco, Shiki, xterm, and react-markdown out of each isolated surface's
// module graph.
const settingsBuild = process.env.AXON_BUILD_ENTRY === "settings";
const extensionsBuild = process.env.AXON_BUILD_ENTRY === "extensions";
const terminalBuild = process.env.AXON_BUILD_ENTRY === "terminal";
const aboutBuild = process.env.AXON_BUILD_ENTRY === "about";
const isolatedSurfaceBuild =
    settingsBuild || extensionsBuild || terminalBuild || aboutBuild;

function dependencyPath(...segments: string[]) {
    const editorPath = path.resolve(editorNodeModules, ...segments);
    if (fs.existsSync(editorPath)) return editorPath;

    // npm workspaces are allowed to hoist direct dependencies to the repository
    // root. Vite resolves aliases before Node's normal package lookup can climb
    // parent folders, so a hardcoded app-level node_modules path makes renderer
    // builds depend on the exact local install layout. Falling back to the
    // workspace node_modules keeps dev, CI, and release installs using the same
    // dependency contract.
    return path.resolve(workspaceNodeModules, ...segments);
}

export default defineConfig({
    // Packaged Electron loads the renderer from file://, not from a web server.
    // Vite's default "/" asset base makes index.html request /assets/... from
    // the filesystem root, which leaves the packaged app on a blank screen. A
    // relative base keeps JS, CSS, workers, and fonts next to index.html in both
    // local production builds and signed/unsigned release artifacts.
    base: "./",
    plugins: [react(), tailwindcss()],
    root: "src/renderer",
    resolve: {
        alias: {
            "@axon-editor": path.resolve(__dirname, "src"),
            "@axon-builtin-terminal": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "terminal",
                "workbench",
            ),
            "@axon-builtin-agent": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "agent",
                "workbench",
            ),
            "@axon-builtin-search": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "search",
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
            "@axon-builtin-code-snapshot": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "code-snapshot",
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
            "@axon-builtin-tasks": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "tasks",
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
            "@axon-builtin-language-tools": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "language-tools",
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
            "@axon-builtin-testing": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "testing",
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
            "@axon-builtin-debugger": path.resolve(
                __dirname,
                "..",
                "..",
                "extensions",
                "builtin",
                "debugger",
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
            "@axon/protocol": path.resolve(
                workspaceNodeModules,
                "@axon",
                "protocol",
                "dist",
                "index.js",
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
            "@xterm/addon-fit": dependencyPath(
                "@xterm",
                "addon-fit",
                "lib",
                "addon-fit.js",
            ),
            "@xterm/addon-web-links": dependencyPath(
                "@xterm",
                "addon-web-links",
                "lib",
                "addon-web-links.js",
            ),
            "@xterm/addon-webgl": dependencyPath(
                "@xterm",
                "addon-webgl",
                "lib",
                "addon-webgl.js",
            ),
            "@xterm/xterm": dependencyPath("@xterm", "xterm"),
            "@monaco-editor/react": dependencyPath(
                "@monaco-editor",
                "react",
                "dist",
                "index.mjs",
            ),
            "monaco-editor": dependencyPath("monaco-editor"),
            "lucide-react": dependencyPath(
                "lucide-react",
                "dist",
                "esm",
                "lucide-react.mjs",
            ),
            react: dependencyPath("react"),
            "react-dom": path.resolve(workspaceNodeModules, "react-dom"),
            "react-dom/client": path.resolve(
                workspaceNodeModules,
                "react-dom",
                "client.js",
            ),
            "react/jsx-runtime": path.resolve(
                workspaceNodeModules,
                "react",
                "jsx-runtime.js",
            ),
            "react-markdown": dependencyPath("react-markdown", "index.js"),
            "rehype-raw": dependencyPath("rehype-raw", "index.js"),
            "remark-gfm": dependencyPath("remark-gfm", "index.js"),
        },
    },
    server: {
        fs: {
            // The renderer entry still lives in src/renderer because index.html and
            // browser-only assets are rooted there, but production IDE modules now
            // live beside it in src/workbench and src/platform. Vite's dev server
            // enforces a filesystem allow-list when serving transformed modules, so
            // without allowing src as a whole the Electron window can load the static
            // splash while the imported workbench module is refused before React
            // mounts.
            allow: [
                path.resolve(__dirname, "src"),
                path.resolve(__dirname, "node_modules"),
                workspaceNodeModules,
                path.resolve(__dirname, "..", "..", "extensions", "builtin"),
            ],
        },
    },
    optimizeDeps: {
        // Monaco worker entrypoints are not normal ESM dependencies in Axon. The
        // renderer imports them with `?worker` so Vite returns a Worker constructor
        // as the default export. If dev pre-bundling optimizes Monaco into
        // node_modules/.vite/deps first, Chromium receives the optimized worker
        // module directly and startup fails with "does not provide an export named
        // default", leaving Electron on the boot splash. Excluding Monaco keeps the
        // worker plugin in control of those imports.
        // Axon carries a narrow xterm parser correction until xtermjs/xterm.js#6011
        // lands upstream. Vite's dependency optimizer keys its cache from package
        // metadata, so mutating the installed runtime does not invalidate an xterm
        // bundle created before that correction existed. Serving xterm directly
        // guarantees development and production execute the same patched module;
        // the stale optimized bundle was why restarting Axon did not fix lost rows.
        exclude: ["monaco-editor", "@xterm/xterm", "pdfjs-dist"],
    },
    // The renderer lives under src/renderer, but Axon's static assets live at
    // editor/public so they can be shared by the app icon, release packaging, and
    // the file-tree icon system. Without this explicit publicDir, Vite looks for
    // src/renderer/public during clean GitHub builds, which means packaged apps
    // can boot with missing Catppuccin SVGs even though a local dist folder still
    // appears to have them from an older build.
    publicDir: path.resolve(__dirname, "public"),
    build: {
        outDir: path.resolve(__dirname, "dist/renderer"),
        // The editor pass owns the folder; the settings, terminal, and about
        // passes fold their chunks next to the editor output instead of clearing it.
        emptyOutDir: !isolatedSurfaceBuild,
        rolldownOptions: {
            input: settingsBuild
                ? {
                      // A dedicated entry file, never the index.html shared bundle.
                      settings: path.resolve(
                          __dirname,
                          "src/renderer/settings.html",
                      ),
                  }
                : extensionsBuild
                  ? {
                        extensions: path.resolve(
                            __dirname,
                            "src/renderer/extensions.html",
                        ),
                    }
                  : terminalBuild
                    ? {
                          terminal: path.resolve(
                              __dirname,
                              "src/renderer/terminal.html",
                          ),
                      }
                    : aboutBuild
                      ? {
                            about: path.resolve(
                                __dirname,
                                "src/renderer/about.html",
                            ),
                        }
                      : {
                            main: path.resolve(
                                __dirname,
                                "src/renderer/index.html",
                            ),
                        },
            output: {
                codeSplitting: {
                    groups: [
                        {
                            name: "monaco",
                            test: /node_modules[\\/]monaco-editor/,
                            priority: 30,
                        },
                        {
                            name: "syntax",
                            // Keep Shiki's engine/runtime together, but leave dist/langs out of
                            // the manual group. Those grammar modules are requested lazily by
                            // language; grouping them here would silently rebuild the old 2.8MB
                            // all-languages chunk and erase the first-edit performance win.
                            test: /node_modules[\\/](?:(?:@shikijs[\\/](?!langs[\\/]))|vscode-textmate|vscode-oniguruma|shiki[\\/](?!dist[\\/]langs))/,
                            priority: 25,
                        },
                        {
                            name: "terminal",
                            test: /node_modules[\\/]@xterm/,
                            priority: 20,
                        },
                        {
                            name: "markdown",
                            test: /node_modules[\\/](react-markdown|remark-|rehype-|unified|micromark)/,
                            priority: 20,
                        },
                        {
                            name: "react",
                            test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                            priority: 15,
                        },
                    ],
                },
            },
        },
    },
    define: {
        "process.env.SPOTIFY_CLIENT_ID": JSON.stringify(
            process.env.SPOTIFY_CLIENT_ID ?? "",
        ),
    },
});
