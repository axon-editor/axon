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

const execFileAsync = promisify(execFile);
const CODELLDB_VERSION = "v1.12.3";
const RELEASES: Record<string, { archive: string; sha256: string }> = {
    "darwin-arm64": {
        archive: "codelldb-darwin-arm64.vsix",
        sha256: "2f114a990e1b368dd1dbd33c80c0e719767af2d228391ec0df0571c957f9ac91",
    },
    "darwin-x64": {
        archive: "codelldb-darwin-x64.vsix",
        sha256: "e25cc716b94c62c07fec268ff2785d2b797245b160502baef8b9c970a0c4d8e8",
    },
    "linux-arm64": {
        archive: "codelldb-linux-arm64.vsix",
        sha256: "0887f67d440554617894266f80706b700907c36b95e6e49d23b95a0e05318101",
    },
    "linux-x64": {
        archive: "codelldb-linux-x64.vsix",
        sha256: "1cd7f386598022b51a5b93b9ffa23e812b23f519cfe1833384ec4bef4bfd1be1",
    },
    "win32-x64": {
        archive: "codelldb-win32-x64.vsix",
        sha256: "a916e509308dac817732f63ca604a8b93ed29cd16f38a2fa9f0b64ed58e8f51a",
    },
};

function releaseKey() {
    return `${process.platform}-${process.arch}`;
}

export class CodeLldbRuntimeManager {
    private readonly root = path.join(
        app.getPath("userData"),
        "debugger-adapters",
        "codelldb",
    );

    async resolve() {
        const binary = path.join(
            this.root,
            "extension",
            "adapter",
            process.platform === "win32" ? "codelldb.exe" : "codelldb",
        );
        return fs
            .access(binary)
            .then(() => ({ command: binary, transport: "tcp" as const }))
            .catch(() => null);
    }

    async install() {
        const existing = await this.resolve();
        if (existing) return existing.command;
        const release = RELEASES[releaseKey()];
        if (!release)
            throw new Error(
                `Axon does not have a managed CodeLLDB runtime for ${releaseKey()}.`,
            );
        const archivePath = path.join(this.root, "downloads", release.archive);
        const stagingRoot = `${this.root}.staging`;
        await fs.mkdir(path.dirname(archivePath), { recursive: true });
        await fs.mkdir(stagingRoot, { recursive: true });
        const archive = await downloadVerifiedArchive({
            url: `https://github.com/vadimcn/codelldb/releases/download/${CODELLDB_VERSION}/${release.archive}`,
            sha256: release.sha256,
            maxBytes: 128 * 1024 * 1024,
        });
        await fs.writeFile(archivePath, archive);
        await execFileAsync("tar", ["-xf", archivePath, "-C", stagingRoot]);
        await fs.rm(this.root, { recursive: true, force: true });
        await fs.mkdir(path.dirname(this.root), { recursive: true });
        await fs.rename(
            path.join(stagingRoot, "extension"),
            path.join(this.root, "extension"),
        );
        await fs.rm(stagingRoot, { recursive: true, force: true });
        const installed = await this.resolve();
        if (!installed)
            throw new Error(
                "CodeLLDB was downloaded, but its adapter binary was not found.",
            );
        return installed.command;
    }
}
