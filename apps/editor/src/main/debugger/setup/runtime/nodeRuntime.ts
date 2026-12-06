/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { app } from "electron";
import { execFile } from "child_process";
import { createHash } from "crypto";
import fs from "fs/promises";
import https from "https";
import path from "path";
import { promisify } from "util";
import { resolveRuntimeCommand } from "../../../languageTools/install/ecosystemInstaller";

const execFileAsync = promisify(execFile);
const NODE_VERSION = "v24.23.0";
const MAX_DOWNLOAD_BYTES = 80 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const NODE_RELEASES: Record<string, { archive: string; sha256: string; root: string; executable: string }> = {
  "darwin-arm64": { archive: "node-v24.23.0-darwin-arm64.tar.gz", sha256: "fceeebf57c1f4f18aa6aa92114e60e3a55fa8a31210fffac52a2886b24a957c6", root: "node-v24.23.0-darwin-arm64", executable: "bin/node" },
  "darwin-x64": { archive: "node-v24.23.0-darwin-x64.tar.gz", sha256: "fea7684ed898b204119a840a8283e7062eb61c5a185c1965996d2ebfc36ef666", root: "node-v24.23.0-darwin-x64", executable: "bin/node" },
  "linux-arm64": { archive: "node-v24.23.0-linux-arm64.tar.xz", sha256: "2887a787e600588c0bac69748f8544b5627aff1e6957634225e6f59940297d7b", root: "node-v24.23.0-linux-arm64", executable: "bin/node" },
  "linux-x64": { archive: "node-v24.23.0-linux-x64.tar.xz", sha256: "2fc22187ff0f84142061112bb34fa8e1f5161172f0735b8aa98ba45917fa2369", root: "node-v24.23.0-linux-x64", executable: "bin/node" },
  "win32-arm64": { archive: "node-v24.23.0-win-arm64.zip", sha256: "aae1d7736df4a9ba8d29aa4e15690b067f3444d19c1988ffddc9edfa7e9fc348", root: "node-v24.23.0-win-arm64", executable: "node.exe" },
  "win32-x64": { archive: "node-v24.23.0-win-x64.zip", sha256: "7f8cb5585b380e593928948c25f94dedea987f5f5a8d51fbbf3b2a1511cc8772", root: "node-v24.23.0-win-x64", executable: "node.exe" },
};

function platformKey() {
  return `${process.platform}-${process.arch}`;
}

export class NodeRuntimeManager {
  private readonly root = path.join(app.getPath("userData"), "debugger-adapters", "node-runtime");

  async resolve(): Promise<string | null> {
    // A developer's Node remains the first choice so Axon respects existing
    // toolchains, versions, and native module setup.
    const systemNode = await resolveRuntimeCommand(["node"]);
    if (systemNode) return systemNode.command;
    const release = NODE_RELEASES[platformKey()];
    if (!release) return null;
    const managedNode = path.join(this.root, release.root, release.executable);
    return fs.access(managedNode).then(() => managedNode).catch(() => null);
  }

  async install(): Promise<string> {
    const release = NODE_RELEASES[platformKey()];
    if (!release) throw new Error(`Axon does not have a managed Node.js runtime for ${platformKey()}.`);
    const archivePath = path.join(this.root, "downloads", release.archive);
    const stagingRoot = path.join(this.root, "staging");
    await fs.mkdir(path.dirname(archivePath), { recursive: true });
    await fs.mkdir(stagingRoot, { recursive: true });
    const archive = await downloadArchive(`https://nodejs.org/dist/${NODE_VERSION}/${release.archive}`);
    const digest = createHash("sha256").update(archive).digest("hex");
    if (digest !== release.sha256) throw new Error("The downloaded Node.js runtime failed SHA-256 verification.");
    await fs.writeFile(archivePath, archive);
    await execFileAsync("tar", ["-xf", archivePath, "-C", stagingRoot]);
    await fs.rm(path.join(this.root, release.root), { recursive: true, force: true });
    await fs.rename(path.join(stagingRoot, release.root), path.join(this.root, release.root));
    return path.join(this.root, release.root, release.executable);
  }
}

function downloadArchive(url: string, redirectCount = 0): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    https.get(url, (response) => {
      if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume();
        if (redirectCount >= MAX_REDIRECTS) return reject(new Error("Node.js download exceeded the redirect limit."));
        void downloadArchive(response.headers.location, redirectCount + 1).then(resolve, reject);
        return;
      }
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`Node.js download failed with HTTP ${response.statusCode ?? "unknown"}.`));
        return;
      }
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      response.on("data", (chunk: Buffer) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_DOWNLOAD_BYTES) {
          response.destroy(new Error("Node.js download exceeded the size limit."));
          return;
        }
        chunks.push(chunk);
      });
      response.once("end", () => resolve(Buffer.concat(chunks)));
      response.once("error", reject);
    }).once("error", reject);
  });
}
