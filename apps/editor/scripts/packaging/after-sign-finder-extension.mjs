/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// electron-builder mac afterSign hook. The app is ad-hoc signed so Info.plist
// and the bundle identifier are bound into the code signature; without that
// binding macOS TCC treats Axon as a nameless Electron build and forgets
// permission grants across launches or updates. The Finder Sync appex is signed
// separately by build-finder-extension, so this hook verifies both the main app
// signature identity and the extension that landed in Contents/PlugIns. A silent
// regression here would ship an app whose Finder toggle or Documents permission
// prompt behaves unpredictably, so malformed signatures fail the build. A
// missing extension only warns: `pack` and the all-platform `dist` commands run
// on macOS without the mac dist scripts' Swift build step, and failing those
// convenience paths helps nobody.

import { existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const EXTENSION_NAME = "AxonFinderSync.appex";

export default async function afterSign(context) {
  const { appOutDir, electronPlatformName } = context;
  if (electronPlatformName !== "darwin") return;

  const productName = context.packager.appInfo.productName;
  const appPath = path.join(appOutDir, `${productName}.app`);
  const appexPath = path.join(
    appPath,
    "Contents",
    "PlugIns",
    EXTENSION_NAME,
  );

  const appPlistResult = spawnSync(
    "xcrun",
    ["plutil", "-convert", "json", "-o", "-", path.join(appPath, "Contents", "Info.plist")],
    { encoding: "utf8" },
  );
  if (appPlistResult.status !== 0) {
    throw new Error(
      `[after-sign-finder-extension] Failed to read ${productName}.app Info.plist`,
    );
  }
  const appInfo = JSON.parse(appPlistResult.stdout);
  const expectedIdentifier =
    typeof appInfo?.CFBundleIdentifier === "string"
      ? appInfo.CFBundleIdentifier
      : "";
  if (!expectedIdentifier) {
    throw new Error(
      `[after-sign-finder-extension] ${productName}.app has no CFBundleIdentifier`,
    );
  }

  const signatureDetails = spawnSync(
    "codesign",
    ["-d", "--verbose=2", appPath],
    { encoding: "utf8" },
  );
  if (signatureDetails.status !== 0) {
    throw new Error(
      `[after-sign-finder-extension] Failed to read ${productName}.app signature`,
    );
  }
  const details = `${signatureDetails.stdout}\n${signatureDetails.stderr}`;
  const identifierMatch = /^Identifier=(.+)$/m.exec(details);
  const identifier = identifierMatch?.[1]?.trim() ?? "";
  if (identifier !== expectedIdentifier) {
    throw new Error(
      `[after-sign-finder-extension] ${productName}.app signature identifier is ` +
        `"${identifier}", expected "${expectedIdentifier}"`,
    );
  }
  if (!/^Info\.plist entries=\d+$/m.test(details)) {
    throw new Error(
      `[after-sign-finder-extension] ${productName}.app signature is not bound to Info.plist`,
    );
  }

  const appVerify = spawnSync(
    "codesign",
    ["--verify", "--deep", "--strict", appPath],
    { stdio: "inherit" },
  );
  if (appVerify.status !== 0) {
    throw new Error(
      `[after-sign-finder-extension] ${productName}.app signature is invalid`,
    );
  }

  if (!existsSync(appexPath)) {
    console.warn(
      `[after-sign-finder-extension] ${EXTENSION_NAME} not found in ${appOutDir}. ` +
        "Run the dist:mac commands (which build the extension first) for Finder " +
        "integration in the packaged app.",
    );
    return;
  }

  const plistResult = spawnSync(
    "xcrun",
    ["plutil", "-convert", "json", "-o", "-", path.join(appexPath, "Contents", "Info.plist")],
    { encoding: "utf8" },
  );
  if (plistResult.status !== 0) {
    throw new Error(
      `[after-sign-finder-extension] Failed to read ${EXTENSION_NAME} Info.plist`,
    );
  }

  const info = JSON.parse(plistResult.stdout);
  const pointId = info?.NSExtension?.NSExtensionPointIdentifier;
  const principalClass = info?.NSExtension?.NSExtensionPrincipalClass;
  if (pointId !== "com.apple.FinderSync" || !principalClass) {
    throw new Error(
      `[after-sign-finder-extension] ${EXTENSION_NAME} is not a Finder Sync extension ` +
        `(NSExtensionPointIdentifier=${pointId}, principalClass=${principalClass})`,
    );
  }

  const verify = spawnSync(
    "codesign",
    ["--verify", "--deep", appexPath],
    { stdio: "inherit" },
  );
  if (verify.status !== 0) {
    throw new Error(
      `[after-sign-finder-extension] ${EXTENSION_NAME} signature is invalid`,
    );
  }

  console.log(
    `[after-sign-finder-extension] Verified ${EXTENSION_NAME} in the packaged app.`,
  );
}