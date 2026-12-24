/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { app } from "electron";
import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";
import { downloadVerifiedArchive } from "../../download/downloadArchive";
import { resolveRuntimeCommand } from "../../../languageTools/install/ecosystemInstaller";

const execFileAsync = promisify(execFile);
const DELVE_VERSION = "v1.27.2";
const RELEASES: Record<
    string,
    { archive: string; sha256: string; binary: string }
> = {
    "darwin-arm64": {
        archive: "dlv_1.27.2_darwin_arm64.tar.gz",
        sha256: "c32fc68e11ff3820ba267ab12c96fa68e3804319f807fc5db4fba3b9d868df26",
        binary: "dlv",
    },
    "darwin-x64": {
        archive: "dlv_1.27.2_darwin_amd64.tar.gz",
        sha256: "66992990307bd0328994960df0cbfa34ecfb16e9cd32f5cf6c83c34912e59cc3",
        binary: "dlv",
    },
    "linux-arm64": {
        archive: "dlv_1.27.2_linux_arm64.tar.gz",
        sha256: "b2969e00711f905d189784654e485ea5bc6c2eaa8c5d3effcb646487f4e0bb2f",
        binary: "dlv",
    },
    "linux-x64": {
        archive: "dlv_1.27.2_linux_amd64.tar.gz",
        sha256: "30783eb68dc1598d965491cc97762270cd63ce13f09d0cac22faa7e3eafc1b9c",
        binary: "dlv",
    },
    "win32-x64": {
        archive: "dlv_1.27.2_windows_amd64.zip",
        sha256: "630b5b9b14c89becb1123790563111c70f7e0cf90820a666582ad1caba05dbd6",
        binary: "dlv.exe",
    },
};

function releaseKey() {
    return `${process.platform}-${process.arch}`;
}

export class DelveRuntimeManager {
    private readonly root = path.join(
        app.getPath("userData"),
        "debugger-adapters",
        "go",
    );

    async resolve(): Promise<string | null> {
        const systemRuntime = await resolveRuntimeCommand([
            process.platform === "win32" ? "dlv.exe" : "dlv",
        ]);
        if (systemRuntime) {
            // A developer's Delve is preferred so Axon respects existing toolchains
            // and avoids downloading a second debugger when the system already works.
            return systemRuntime.command;
        }
        const release = RELEASES[releaseKey()];
        if (!release) return null;
        const binary = path.join(this.root, release.binary);
        return fs
            .access(binary)
            .then(() => binary)
            .catch(() => null);
    }

    async install(): Promise<string> {
        const existingRuntime = await this.resolve();
        if (existingRuntime) return existingRuntime;
        const release = RELEASES[releaseKey()];
        if (!release)
            throw new Error(
                `Axon does not have a managed Delve runtime for ${releaseKey()}.`,
            );
        const archivePath = path.join(this.root, "downloads", release.archive);
        const stagingRoot = path.join(this.root, "staging");
        await fs.mkdir(path.dirname(archivePath), { recursive: true });
        await fs.mkdir(stagingRoot, { recursive: true });
        const archive = await downloadVerifiedArchive({
            url: `https://github.com/go-delve/delve/releases/download/${DELVE_VERSION}/${release.archive}`,
            sha256: release.sha256,
            maxBytes: 32 * 1024 * 1024,
        });
        await fs.writeFile(archivePath, archive);
        await execFileAsync("tar", ["-xf", archivePath, "-C", stagingRoot]);
        const stagedBinary = path.join(stagingRoot, release.binary);
        const finalBinary = path.join(this.root, release.binary);
        await fs.rm(finalBinary, { force: true });
        await fs.rename(stagedBinary, finalBinary);
        if (process.platform !== "win32") await fs.chmod(finalBinary, 0o755);
        return finalBinary;
    }
}
