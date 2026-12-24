/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import path from "node:path";

const CLI_OPEN_FOLDER_FLAG = "--axon-open-folder";
const CLI_OPEN_FILE_FLAG = "--axon-open-file";

const findAbsoluteFlagValue = (argv: string[], flag: string) => {
    for (let index = 0; index < argv.length; index += 1) {
        const argument = argv[index];
        if (argument === flag) {
            const candidate = argv[index + 1];
            return candidate && path.isAbsolute(candidate)
                ? path.resolve(candidate)
                : null;
        }

        const prefix = `${flag}=`;
        if (argument.startsWith(prefix)) {
            const candidate = argument.slice(prefix.length);
            return candidate && path.isAbsolute(candidate)
                ? path.resolve(candidate)
                : null;
        }
    }
    return null;
};

export const findCliOpenFileArgument = (argv: string[]) =>
    findAbsoluteFlagValue(argv, CLI_OPEN_FILE_FLAG);

export const hasCliOpenArgument = (argv: string[]) =>
    argv.some(
        (argument) =>
            argument === CLI_OPEN_FOLDER_FLAG ||
            argument.startsWith(`${CLI_OPEN_FOLDER_FLAG}=`) ||
            argument === CLI_OPEN_FILE_FLAG ||
            argument.startsWith(`${CLI_OPEN_FILE_FLAG}=`),
    );

export const findCliOpenFolderArgument = (argv: string[]) => {
    const explicitFolder = findAbsoluteFlagValue(argv, CLI_OPEN_FOLDER_FLAG);
    if (explicitFolder) return explicitFolder;

    // A file-only request derives its workspace root from the file's parent in
    // main. Returning early stops the legacy positional fallback from treating
    // the PDF path as the workspace folder.
    if (findCliOpenFileArgument(argv)) return null;

    // Linux and Windows launchers commonly append the selected folder without a
    // named flag. The executable is argv[0], while Electron switches and protocol
    // URLs are not workspace paths, so the first remaining absolute argument is
    // the only safe legacy candidate.
    const candidate = argv
        .slice(1)
        .find(
            (argument) =>
                path.isAbsolute(argument) &&
                !argument.startsWith("axon:") &&
                !argument.startsWith("-") &&
                !argument.endsWith(".app"),
        );
    return candidate ? path.resolve(candidate) : null;
};
