/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "fs/promises";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { resolveNativeLaunchRequest } from "./nativeLaunch";

describe("resolveNativeLaunchRequest", () => {
    it("loads a C++ executable from the nearest launch configuration", async () => {
        const root = await fs.mkdtemp(
            path.join(os.tmpdir(), "axon-native-launch-"),
        );
        await fs.mkdir(path.join(root, ".vscode"));
        await fs.writeFile(
            path.join(root, ".vscode", "launch.json"),
            JSON.stringify({
                configurations: [
                    {
                        type: "cppdbg",
                        program: "build/app",
                        args: ["--check"],
                        stopOnEntry: true,
                    },
                ],
            }),
        );
        const request = await resolveNativeLaunchRequest({
            adapterId: "cpp",
            program: path.join(root, "src", "main.cpp"),
            cwd: root,
            args: [],
        });
        expect(request.program).toBe(path.join(root, "build", "app"));
        expect(request.args).toEqual(["--check"]);
        expect(request.stopOnEntry).toBe(true);
        await fs.rm(root, { recursive: true, force: true });
    });

    it("keeps a direct native request when no launch configuration exists", async () => {
        const request = {
            adapterId: "rust" as const,
            program: "/tmp/app",
            cwd: "/tmp",
            args: [],
        };
        await expect(resolveNativeLaunchRequest(request)).resolves.toEqual(
            request,
        );
    });
});
