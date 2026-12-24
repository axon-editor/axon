/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// One list for the workspace index and the file watcher. Keeping them separate
// let the watcher fall behind the index, most visibly on React Native projects
// where `ios/Pods` holds tens of thousands of headers. Watching that tree
// exhausts the file descriptor table and every later child process fails with
// spawn EBADF, including Git.
const GENERATED_DIRECTORY_NAMES = new Set([
    ".angular",
    ".build",
    ".cache",
    ".dart_tool",
    ".ds_store",
    ".expo",
    ".git",
    ".go-build",
    ".gocache",
    ".gradle",
    ".mypy_cache",
    ".next",
    ".nuxt",
    ".output",
    ".parcel-cache",
    ".pnpm-store",
    ".pytest_cache",
    ".ruff_cache",
    ".svelte-kit",
    ".terraform",
    ".tox",
    ".turbo",
    ".venv",
    ".vite",
    ".yarn",
    "__pycache__",
    "bin",
    "bower_components",
    "build",
    "carthage",
    "coverage",
    "coverage-final",
    "debug",
    "deriveddata",
    "dist",
    "elm-stuff",
    "gocache",
    "go-build",
    "node_modules",
    "obj",
    "out",
    "pkg",
    "pods",
    "release",
    "release-builds",
    "target",
    "tmp",
    "vendor",
    "venv",
    "zig-cache",
]);

export const isGeneratedDirectoryName = (segment: string) =>
    GENERATED_DIRECTORY_NAMES.has(segment.toLowerCase());
