/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { minimatch } from "minimatch";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const editorRoot = path.resolve(__dirname, "..", "..");
const cliArgs = process.argv.slice(2);
const packagingOnly = cliArgs.includes("--packaging-only");
const platformKey =
  cliArgs.find((argument) => !argument.startsWith("--")) ||
  `${process.platform}-${process.arch}`;
const languageServerRoot = path.join(
  editorRoot,
  "build",
  "language-servers",
  platformKey,
);
const packageJsonPath = path.join(editorRoot, "package.json");
const packageLockPath = path.join(editorRoot, "..", "..", "package-lock.json");

const nodeBackedLanguageServerPackages = [
  "@astrojs/language-server",
  "@mdx-js/language-server",
  "@prisma/language-server",
  "@tailwindcss/language-server",
  "@vue/language-server",
  "bash-language-server",
  "dockerfile-language-server-nodejs",
  "graphql-language-service-server",
  "intelephense",
  "pyright",
  "svelte-language-server",
  "typescript",
  "typescript-language-server",
  "vscode-langservers-extracted",
  "yaml-language-server",
];

const managedBundles = [
  { id: "go", executable: platformKey.startsWith("win32") ? "gopls.cmd" : "gopls" },
];

async function assertFile(filePath, label) {
  const stat = await fs.stat(filePath).catch(() => null);
  if (!stat?.isFile()) {
    throw new Error(`${label} missing at ${path.relative(editorRoot, filePath)}`);
  }
}

async function verifyBundle(bundle) {
  const bundleRoot = path.join(languageServerRoot, bundle.id);
  const wrapperPath = path.join(bundleRoot, "bin", bundle.executable);
  const runtimeRoot = path.join(bundleRoot, "runtime");

  // Axon's runtime resolver depends on one stable wrapper under bin/ and the
  // downloaded upstream server tree under runtime/. Verifying both catches the
  // release failure where a download succeeds but the packaged app ships no
  // startable server for completions.
  await assertFile(wrapperPath, `${bundle.id} wrapper`);
  const runtimeStat = await fs.stat(runtimeRoot).catch(() => null);
  if (!runtimeStat?.isDirectory()) {
    throw new Error(
      `${bundle.id} runtime missing at ${path.relative(editorRoot, runtimeRoot)}`,
    );
  }
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

function resolvePackageLockDependency(packages, dependencyName, fromPackagePath) {
  const localCandidate = `${fromPackagePath}/node_modules/${dependencyName}`;
  if (packages[localCandidate]) return localCandidate;

  const parts = fromPackagePath.split("/");

  for (;;) {
    const nodeModulesIndex = parts.lastIndexOf("node_modules");
    const base =
      nodeModulesIndex >= 0
        ? parts.slice(0, nodeModulesIndex + 1).join("/")
        : "node_modules";
    const candidate = `${base}/${dependencyName}`;
    if (packages[candidate]) return candidate;

    if (nodeModulesIndex < 0) return null;
    parts.splice(nodeModulesIndex, parts.length - nodeModulesIndex);
  }
}

function toEditorPackagePattern(packageLockPath) {
  return packageLockPath.startsWith("apps/editor/")
    ? packageLockPath.slice("apps/editor/".length)
    : packageLockPath;
}

function collectNodeBackedLanguageServerPackages(packageLock) {
  const packages = packageLock.packages ?? {};
  const seen = new Set();

  function walk(packageLockPath) {
    if (!packageLockPath || seen.has(packageLockPath)) return;
    const entry = packages[packageLockPath];
    if (!entry) return;

    seen.add(packageLockPath);
    for (const dependencyField of ["dependencies", "peerDependencies"]) {
      for (const dependencyName of Object.keys(entry[dependencyField] ?? {})) {
        walk(
          resolvePackageLockDependency(
            packages,
            dependencyName,
            packageLockPath,
          ),
        );
      }
    }
  }

  for (const packageName of nodeBackedLanguageServerPackages) {
    // The repository now uses one root package-lock for npm workspaces. Editor
    // dependencies are therefore recorded under apps/editor/node_modules in
    // the lockfile, while electron-builder still sees them as node_modules
    // relative to apps/editor. I walk the workspace path first and normalize it
    // back to the editor-relative package pattern before checking build.files.
    walk(`apps/editor/node_modules/${packageName}`);
    walk(`node_modules/${packageName}`);
  }

  return [...seen]
    .map(toEditorPackagePattern)
    .sort((left, right) => left.localeCompare(right));
}

async function verifyNodeBackedLanguageServerPackaging() {
  const [packageJson, packageLock] = await Promise.all([
    readJson(packageJsonPath),
    readJson(packageLockPath),
  ]);
  const requiredPackages = collectNodeBackedLanguageServerPackages(packageLock);
  const files = new Set(packageJson.build?.files ?? []);
  // build.files collapses npm packages into scope/name wildcards, so exact
  // pattern lookup no longer catches a missing language-server dependency.
  // Match each package manifest with electron-builder's glob semantics instead.
  const positiveFilePatterns = [...files].filter(
    (pattern) => typeof pattern === "string" && !pattern.startsWith("!"),
  );
  const asarUnpack = new Set(packageJson.build?.asarUnpack ?? []);
  const missingPackages = requiredPackages.filter(
    (packagePath) =>
      !positiveFilePatterns.some((pattern) =>
        minimatch(`${packagePath}/package.json`, pattern, { dot: true }),
      ),
  );
  const allNodeModulesAreUnpacked =
    asarUnpack.has("node_modules/**/*") || asarUnpack.has("node_modules/**");
  const nativeModuleUnpackPattern = "node_modules/**/*.node";
  const unpacksNativeModules = asarUnpack.has(nativeModuleUnpackPattern);

  // Electron's Node mode understands app.asar paths and resolves sibling
  // JavaScript, JSON, and WASM dependencies from the archive. Native Node
  // bindings are the exception because the operating-system loader requires a
  // real file. Keeping only *.node files unpacked preserves startable Tailwind
  // watchers without expanding hundreds of pure-JavaScript packages into the
  // installation directory.
  if (
    missingPackages.length > 0 ||
    allNodeModulesAreUnpacked ||
    !unpacksNativeModules
  ) {
    throw new Error(
      [
        "npm language-server packaging is incomplete.",
        missingPackages.length
          ? `Missing from build.files (${missingPackages.length}): ${missingPackages.join(", ")}`
          : "",
        allNodeModulesAreUnpacked
          ? "build.asarUnpack must not unpack the complete node_modules tree."
          : "",
        !unpacksNativeModules
          ? `Missing native binding rule from build.asarUnpack: ${nativeModuleUnpackPattern}`
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }

  console.log(
    `verified ${requiredPackages.length} npm language-server packages and native-only ASAR unpacking`,
  );
}

async function verifyOnlyGoIsPackagedAsANativeServer() {
  const packageJson = await readJson(packageJsonPath);
  const languageServerResource = (packageJson.build?.extraResources ?? []).find(
    (resource) => resource.to === "language-servers",
  );
  const filters = languageServerResource?.filter ?? [];
  if (filters.length !== 1 || filters[0] !== "**/go/**/*") {
    throw new Error(
      "Native language-server packaging must include only the baked Go server.",
    );
  }
}

async function main() {
  if (!packagingOnly) {
    const rootStat = await fs.stat(languageServerRoot).catch(() => null);
    if (!rootStat?.isDirectory()) {
      throw new Error(
        `language server platform root missing at ${path.relative(
          editorRoot,
          languageServerRoot,
        )}`,
      );
    }

    for (const bundle of managedBundles) {
      await verifyBundle(bundle);
    }
  }

  await verifyNodeBackedLanguageServerPackaging();
  await verifyOnlyGoIsPackagedAsANativeServer();

  console.log(
    packagingOnly
      ? "verified npm language-server release packaging"
      : `verified managed language servers for ${platformKey}`,
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
