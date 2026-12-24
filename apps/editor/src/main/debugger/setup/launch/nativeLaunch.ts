/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "fs/promises";
import path from "path";
import type { DapLaunchRequest } from "../../../../shared/editor/debugging/dap";

interface LaunchConfiguration {
    type?: string;
    program?: string;
    cwd?: string;
    args?: string[];
    stopOnEntry?: boolean;
}

const NATIVE_TYPES: Record<"cpp" | "rust", string[]> = {
    cpp: ["cppdbg", "cppvsdbg", "lldb", "codelldb"],
    rust: ["lldb", "codelldb"],
};

export async function resolveNativeLaunchRequest(
    request: DapLaunchRequest,
): Promise<DapLaunchRequest> {
    if (request.adapterId !== "cpp" && request.adapterId !== "rust")
        return request;
    const configuration = await readLaunchConfiguration(
        request.cwd,
        request.adapterId,
    );
    if (!configuration?.program) return request;
    const configurationRoot = configuration.cwd
        ? path.resolve(request.cwd, configuration.cwd)
        : request.cwd;
    return {
        ...request,
        program: path.resolve(configurationRoot, configuration.program),
        cwd: configurationRoot,
        args: configuration.args ?? request.args,
        stopOnEntry: configuration.stopOnEntry ?? request.stopOnEntry,
    };
}

async function readLaunchConfiguration(
    startPath: string,
    adapterId: "cpp" | "rust",
) {
    let currentPath = startPath;
    while (true) {
        const configurationPath = path.join(
            currentPath,
            ".vscode",
            "launch.json",
        );
        const configuration = await readMatchingConfiguration(
            configurationPath,
            adapterId,
        );
        if (configuration) return configuration;
        const parentPath = path.dirname(currentPath);
        if (parentPath === currentPath) return null;
        currentPath = parentPath;
    }
}

async function readMatchingConfiguration(
    configurationPath: string,
    adapterId: "cpp" | "rust",
) {
    try {
        const source = await fs.readFile(configurationPath, "utf8");
        const parsed = JSON.parse(source) as {
            configurations?: LaunchConfiguration[];
        };
        return (
            parsed.configurations?.find(
                (configuration) =>
                    configuration.type &&
                    NATIVE_TYPES[adapterId].includes(configuration.type) &&
                    configuration.program,
            ) ?? null
        );
    } catch {
        // A malformed or absent launch file should not prevent a direct launch
        // request, because users can still provide the executable explicitly.
        return null;
    }
}
