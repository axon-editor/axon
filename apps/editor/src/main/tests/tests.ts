/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import fs from "fs";
import path from "path";
import {
    type TestDiscoveryResult,
    type TestFinishedEvent,
    type TestItem,
    type TestOutputEvent,
    type TestProvider,
    type TestRunResult,
    type TestStopResult,
} from "../../shared/editor/testing/tests";
import { getDeveloperToolSpawnEnvironment } from "../process/environment";
import {
    detectPythonVirtualEnvForWorkspace,
    resolvePythonEnvironmentSelection,
} from "../lsp/discovery/pythonEnvironment";

interface TestManagerDependencies {
    sendToRenderer: (channel: string, payload?: unknown) => void;
    getSpawnEnvironment?: () => Promise<NodeJS.ProcessEnv>;
    resolvePythonEnvironment?: (
        folderPath: string,
    ) => Promise<{ interpreterPath: string; fromVirtualEnv: boolean }>;
}

type TestRunSender = (channel: string, payload?: unknown) => void;

interface ActiveTestRun {
    child: ChildProcessWithoutNullStreams;
    ownerId: number;
}

const TEST_DISCOVERY_IGNORE = new Set([
    ".git",
    ".cache",
    ".gocache",
    ".go-cache",
    ".gradle",
    ".mypy_cache",
    ".next",
    ".nyc_output",
    ".parcel-cache",
    ".pytest_cache",
    ".ruff_cache",
    ".tox",
    ".turbo",
    ".vite",
    ".venv",
    "__generated__",
    "__pycache__",
    "build",
    "coverage",
    "dist",
    "gen",
    "generated",
    "go-build",
    "gocache",
    "node_modules",
    "out",
    "target",
    "vendor",
    "venv",
]);
const MAX_TEST_ITEMS = 250;
const MAX_PROJECT_ROOT_SCAN_DEPTH = 6;

// Python projects are recognized by several ecosystems. `manage.py` is
// included because a Django project often ships only requirements.txt, and
// `tests.py` files never matched the old `test_*.py` filter.
const PYTHON_PROJECT_MARKERS = [
    "manage.py",
    "pytest.ini",
    "pyproject.toml",
    "requirements.txt",
    "setup.py",
    "setup.cfg",
    "Pipfile",
    "poetry.lock",
    "uv.lock",
    "tox.ini",
];

const PYTEST_CONFIG_MARKERS = [
    "pytest.ini",
    "pyproject.toml",
    "setup.cfg",
    "tox.ini",
];

function isPythonTestFile(filePath: string) {
    const name = path.basename(filePath).toLowerCase();
    return (
        name.endsWith(".py") &&
        (name.startsWith("test") || name.endsWith("_test.py"))
    );
}

interface PackageJson {
    scripts?: Record<string, string>;
    workspaces?: string[] | { packages?: string[] };
}

export class TestManager {
    private readonly activeRuns = new Map<string, ActiveTestRun>();
    private readonly runStartedAt = new Map<string, number>();
    private readonly stoppingRuns = new Set<string>();
    private readonly pendingRunCountByOwner = new Map<number, number>();
    private readonly stopGenerationByOwner = new Map<number, number>();
    private readonly deps: TestManagerDependencies;

    constructor(deps: TestManagerDependencies) {
        this.deps = deps;
    }

    async discover(folderPath: string): Promise<TestDiscoveryResult> {
        const providers: TestProvider[] = [];
        const items: TestItem[] = [];

        // Discovery reads each project's package.json from disk. Keeping those reads
        // async prevents the Test Explorer from blocking file opens in the main
        // process while it walks workspace manifests.
        const projectRoots = await this.discoverProjectRoots(folderPath);
        for (const projectRoot of projectRoots) {
            const rootLabel = this.formatProjectRootLabel(
                folderPath,
                projectRoot,
            );
            const packageJson = await this.readPackageJson(projectRoot);

            for (const [scriptName, command] of Object.entries(
                packageJson?.scripts ?? {},
            )) {
                if (
                    !/\b(test|vitest|jest)\b/i.test(`${scriptName} ${command}`)
                ) {
                    continue;
                }

                const providerId = this.providerId(
                    "npm",
                    projectRoot,
                    folderPath,
                    scriptName,
                );
                providers.push({
                    id: providerId,
                    kind: "npm",
                    label:
                        rootLabel === "."
                            ? `npm run ${scriptName}`
                            : `${rootLabel}: npm run ${scriptName}`,
                    detail: command,
                    rootPath: projectRoot,
                    scriptName,
                });
                items.push({
                    id: providerId,
                    providerId,
                    label: scriptName,
                    detail: command,
                    path: null,
                    kind: "script",
                });
            }

            if (fs.existsSync(path.join(projectRoot, "go.mod"))) {
                const providerId = this.providerId(
                    "go",
                    projectRoot,
                    folderPath,
                    "test",
                );
                providers.push({
                    id: providerId,
                    kind: "go",
                    label:
                        rootLabel === "."
                            ? "go test ./..."
                            : `${rootLabel}: go test ./...`,
                    detail: "Run Go tests for the module",
                    rootPath: projectRoot,
                });
                items.push(
                    ...this.discoverGoTestPackages(
                        folderPath,
                        projectRoot,
                        providerId,
                    ),
                );
            }

            if (
                PYTHON_PROJECT_MARKERS.some((marker) =>
                    fs.existsSync(path.join(projectRoot, marker)),
                )
            ) {
                const pythonEnvironment =
                    await this.resolvePythonEnvironment(projectRoot);
                // Django uses manage.py as its runner. A pytest config stays the
                // stronger signal because Django projects can opt into pytest, and
                // guessing the runner wrong makes every discovered target fail.
                const usesPytest =
                    (await this.hasPytestConfiguration(projectRoot)) ||
                    !fs.existsSync(path.join(projectRoot, "manage.py"));
                const providerKind = usesPytest ? "pytest" : "django";
                const providerId = this.providerId(
                    providerKind,
                    projectRoot,
                    folderPath,
                    "test",
                );
                providers.push(
                    usesPytest
                        ? {
                              id: providerId,
                              kind: "pytest",
                              label:
                                  rootLabel === "."
                                      ? "pytest"
                                      : `${rootLabel}: pytest`,
                              detail: "Run Python tests with pytest",
                              rootPath: projectRoot,
                              pythonPath: pythonEnvironment.fromVirtualEnv
                                  ? pythonEnvironment.interpreterPath
                                  : undefined,
                          }
                        : {
                              id: providerId,
                              kind: "django",
                              label:
                                  rootLabel === "."
                                      ? "manage.py test"
                                      : `${rootLabel}: manage.py test`,
                              detail: "Run Django tests with manage.py",
                              rootPath: projectRoot,
                              pythonPath: pythonEnvironment.interpreterPath,
                          },
                );
                items.push(
                    ...this.discoverTestFiles(
                        projectRoot,
                        providerId,
                        /\.py$/i,
                        isPythonTestFile,
                    ).map((item) => ({
                        ...item,
                        label: this.formatNestedItemLabel(
                            folderPath,
                            item.path,
                            item.label,
                        ),
                    })),
                );
            }

            if (fs.existsSync(path.join(projectRoot, "Cargo.toml"))) {
                const providerId = this.providerId(
                    "cargo",
                    projectRoot,
                    folderPath,
                    "test",
                );
                providers.push({
                    id: providerId,
                    kind: "cargo",
                    label:
                        rootLabel === "."
                            ? "cargo test"
                            : `${rootLabel}: cargo test`,
                    detail: "Run Rust tests",
                    rootPath: projectRoot,
                });
                items.push(
                    ...this.discoverTestFiles(
                        projectRoot,
                        providerId,
                        /\.rs$/i,
                        (filePath) =>
                            filePath.includes(`${path.sep}tests${path.sep}`) ||
                            filePath.endsWith(`${path.sep}lib.rs`) ||
                            filePath.endsWith(`${path.sep}main.rs`),
                    ).map((item) => ({
                        ...item,
                        label: this.formatNestedItemLabel(
                            folderPath,
                            item.path,
                            item.label,
                        ),
                    })),
                );
            }
        }

        return {
            ok: true,
            message:
                providers.length === 0
                    ? "No test providers found."
                    : `Found ${providers.length} test provider${providers.length === 1 ? "" : "s"}.`,
            providers,
            items,
        };
    }

    private async readPackageJson(
        projectRoot: string,
    ): Promise<PackageJson | null> {
        const packageJsonPath = path.join(projectRoot, "package.json");
        if (!fs.existsSync(packageJsonPath)) return null;

        try {
            const raw = await fs.promises.readFile(packageJsonPath, "utf-8");
            return JSON.parse(raw) as PackageJson;
        } catch {
            // Invalid package metadata should not hide Go, Rust, or Python providers
            // from the same workspace. Discovery keeps moving so one broken manifest
            // does not make the whole Test Explorer look empty.
            return null;
        }
    }

    private async hasPytestConfiguration(projectRoot: string) {
        if (fs.existsSync(path.join(projectRoot, "pytest.ini"))) return true;

        // pyproject.toml and setup.cfg can carry non-pytest config, so the file
        // name alone is not enough to choose pytest over Django's manage.py.
        for (const marker of PYTEST_CONFIG_MARKERS) {
            const markerPath = path.join(projectRoot, marker);
            if (!fs.existsSync(markerPath)) continue;
            try {
                const content = await fs.promises.readFile(markerPath, "utf-8");
                if (/\[\s*(?:tool[.:])?pytest/i.test(content)) return true;
            } catch {
                // An unreadable config file should not hide the project itself.
            }
        }

        return false;
    }

    private async resolvePythonEnvironment(folderPath: string) {
        if (this.deps.resolvePythonEnvironment) {
            return this.deps.resolvePythonEnvironment(folderPath);
        }

        try {
            const selection =
                await detectPythonVirtualEnvForWorkspace(folderPath);
            const resolved = await resolvePythonEnvironmentSelection(
                selection,
                folderPath,
            );
            if (resolved.interpreterPath) {
                return {
                    interpreterPath: resolved.interpreterPath,
                    fromVirtualEnv: Boolean(resolved.virtualEnvPath),
                };
            }
        } catch {
            // A broken environment probe falls back to the interpreter on PATH so
            // discovery still lists tests the user can run after fixing the env.
        }

        return {
            interpreterPath:
                process.platform === "win32" ? "python" : "python3",
            fromVirtualEnv: false,
        };
    }

    private djangoTestLabel(projectRoot: string, filePath: string) {
        const relativePath = path
            .relative(projectRoot, filePath)
            .replace(/\\/g, "/");
        if (!relativePath || relativePath.startsWith("..")) return null;
        if (!relativePath.endsWith(".py")) return null;
        return relativePath.slice(0, -3).split("/").filter(Boolean).join(".");
    }

    private async discoverProjectRoots(folderPath: string): Promise<string[]> {
        const roots = new Set<string>([folderPath]);
        const packageJson = await this.readPackageJson(folderPath);
        const workspacePatterns = Array.isArray(packageJson?.workspaces)
            ? packageJson.workspaces
            : (packageJson?.workspaces?.packages ?? []);

        for (const pattern of workspacePatterns) {
            for (const workspaceRoot of this.expandWorkspacePattern(
                folderPath,
                pattern,
            )) {
                roots.add(workspaceRoot);
            }
        }

        // Test discovery follows real project markers instead of assuming a fixed
        // repository layout. A workspace can contain Go modules, npm packages,
        // Python projects, or Cargo crates under any folder name. I scan with a
        // bounded depth and skip dependency/build folders so opening a monorepo
        // root still finds nested projects without crawling the whole filesystem.
        this.collectMarkedProjectRoots(
            folderPath,
            roots,
            MAX_PROJECT_ROOT_SCAN_DEPTH,
        );

        return [...roots].sort((a, b) => a.localeCompare(b));
    }

    private expandWorkspacePattern(
        folderPath: string,
        pattern: string,
    ): string[] {
        const normalizedPattern = pattern.replace(/\\/g, "/");
        if (!normalizedPattern.endsWith("/*")) {
            const absolutePath = path.resolve(folderPath, normalizedPattern);
            return fs.existsSync(absolutePath) ? [absolutePath] : [];
        }

        const parent = path.resolve(folderPath, normalizedPattern.slice(0, -2));
        try {
            return fs
                .readdirSync(parent, { withFileTypes: true })
                .filter(
                    (entry) =>
                        entry.isDirectory() &&
                        !this.shouldIgnoreDiscoveryEntry(entry.name),
                )
                .map((entry) => path.join(parent, entry.name));
        } catch {
            return [];
        }
    }

    private collectMarkedProjectRoots(
        directory: string,
        roots: Set<string>,
        depthRemaining: number,
    ) {
        if (depthRemaining < 0) return;

        let entries: fs.Dirent[];
        try {
            entries = fs.readdirSync(directory, { withFileTypes: true });
        } catch {
            return;
        }

        const markerNames = new Set(entries.map((entry) => entry.name));
        if (
            markerNames.has("package.json") ||
            markerNames.has("go.mod") ||
            markerNames.has("Cargo.toml") ||
            PYTHON_PROJECT_MARKERS.some((marker) => markerNames.has(marker))
        ) {
            roots.add(directory);
        }

        for (const entry of entries) {
            if (
                !entry.isDirectory() ||
                this.shouldIgnoreDiscoveryEntry(entry.name)
            )
                continue;
            this.collectMarkedProjectRoots(
                path.join(directory, entry.name),
                roots,
                depthRemaining - 1,
            );
        }
    }

    private shouldIgnoreDiscoveryEntry(name: string) {
        const lowerName = name.toLowerCase();
        if (TEST_DISCOVERY_IGNORE.has(lowerName)) return true;

        // Test discovery is intentionally project-aware, not artifact-aware. Go,
        // Python, Node, Rust, and build tools can create nested cache directories
        // whose names vary by platform or environment. Treating those cache and
        // generated-folder names as dead zones keeps the Test Explorer focused on
        // source-owned tests and prevents huge generated trees from making the UI
        // slow or showing meaningless providers.
        return (
            lowerName.includes("gocache") ||
            lowerName.startsWith("go-build") ||
            lowerName.endsWith(".cache") ||
            lowerName === "generated" ||
            lowerName === "__generated__"
        );
    }

    private providerId(
        kind: TestProvider["kind"],
        projectRoot: string,
        folderPath: string,
        suffix: string,
    ) {
        const relativeRoot =
            path.relative(folderPath, projectRoot).replace(/\\/g, "/") || ".";
        return `${kind}:${relativeRoot}:${suffix}`;
    }

    private formatProjectRootLabel(folderPath: string, projectRoot: string) {
        return (
            path.relative(folderPath, projectRoot).replace(/\\/g, "/") || "."
        );
    }

    private formatNestedItemLabel(
        folderPath: string,
        itemPath: string | null,
        fallbackLabel: string,
    ) {
        if (!itemPath) return fallbackLabel;
        return path.relative(folderPath, itemPath).replace(/\\/g, "/");
    }

    private discoverTestFiles(
        folderPath: string,
        providerId: string,
        extensionPattern: RegExp,
        predicate: (filePath: string) => boolean,
    ): TestItem[] {
        const items: TestItem[] = [];
        const visit = (directory: string) => {
            if (items.length >= MAX_TEST_ITEMS) return;
            let entries: fs.Dirent[];
            try {
                entries = fs.readdirSync(directory, { withFileTypes: true });
            } catch {
                return;
            }

            for (const entry of entries) {
                if (items.length >= MAX_TEST_ITEMS) return;
                if (this.shouldIgnoreDiscoveryEntry(entry.name)) continue;
                const absolutePath = path.join(directory, entry.name);
                if (entry.isDirectory()) {
                    visit(absolutePath);
                    continue;
                }
                if (
                    entry.isFile() &&
                    extensionPattern.test(entry.name) &&
                    predicate(absolutePath)
                ) {
                    const relativePath = path.relative(
                        folderPath,
                        absolutePath,
                    );
                    items.push({
                        id: `${providerId}:${relativePath}`,
                        providerId,
                        label: relativePath.replace(/\\/g, "/"),
                        detail: absolutePath,
                        path: absolutePath,
                        kind: "file",
                    });
                }
            }
        };

        visit(folderPath);
        return items;
    }

    private discoverGoTestPackages(
        workspaceRoot: string,
        projectRoot: string,
        providerId: string,
    ): TestItem[] {
        const packageDirectories = new Set<string>();
        const visit = (directory: string) => {
            if (packageDirectories.size >= MAX_TEST_ITEMS) return;
            let entries: fs.Dirent[];
            try {
                entries = fs.readdirSync(directory, { withFileTypes: true });
            } catch {
                return;
            }

            for (const entry of entries) {
                if (packageDirectories.size >= MAX_TEST_ITEMS) return;
                if (this.shouldIgnoreDiscoveryEntry(entry.name)) continue;
                const absolutePath = path.join(directory, entry.name);
                if (entry.isDirectory()) {
                    visit(absolutePath);
                    continue;
                }
                if (entry.isFile() && entry.name.endsWith("_test.go")) {
                    packageDirectories.add(directory);
                }
            }
        };

        visit(projectRoot);

        return [...packageDirectories]
            .sort((a, b) => a.localeCompare(b))
            .map((packageDirectory) => {
                const packagePath =
                    path
                        .relative(projectRoot, packageDirectory)
                        .replace(/\\/g, "/") || ".";
                const workspaceLabel = path
                    .relative(workspaceRoot, packageDirectory)
                    .replace(/\\/g, "/");
                const commandPath = this.formatRelativeCommandPath(packagePath);

                return {
                    id: `${providerId}:${packagePath}`,
                    providerId,
                    label: workspaceLabel || ".",
                    detail: `go test ${commandPath}`,
                    path: packageDirectory,
                    kind: "package" as const,
                };
            });
    }

    private getProviderCommand(
        provider: TestProvider,
        target?: TestItem | null,
    ) {
        if (provider.kind === "npm") {
            return {
                command: process.platform === "win32" ? "npm.cmd" : "npm",
                args: ["run", provider.scriptName ?? "test"],
            };
        }
        if (provider.kind === "go") {
            const packagePath = target?.path
                ? this.formatRelativeCommandPath(
                      path
                          .relative(provider.rootPath, target.path)
                          .replace(/\\/g, "/") || ".",
                  )
                : "./...";
            return { command: "go", args: ["test", packagePath] };
        }
        if (provider.kind === "pytest") {
            const args = target?.path ? [target.path] : [];
            return provider.pythonPath
                ? {
                      command: provider.pythonPath,
                      args: ["-m", "pytest", ...args],
                  }
                : { command: "pytest", args };
        }
        if (provider.kind === "django") {
            const command =
                provider.pythonPath ??
                (process.platform === "win32" ? "python" : "python3");
            const args = ["manage.py", "test"];
            if (target?.path) {
                const label = this.djangoTestLabel(
                    provider.rootPath,
                    target.path,
                );
                if (label) args.push(label);
            }
            return { command, args };
        }
        return {
            command: "cargo",
            args: target?.path
                ? ["test", "--test", path.basename(target.path, ".rs")]
                : ["test"],
        };
    }

    private formatRelativeCommandPath(relativePath: string) {
        return relativePath === "." ? "." : `./${relativePath}`;
    }

    private sendOutput(send: TestRunSender, event: TestOutputEvent) {
        send("tests:output", event);
    }

    private sendFinished(send: TestRunSender, event: TestFinishedEvent) {
        send("tests:finished", event);
    }

    async run(
        folderPath: string,
        providerId: string,
        targetId?: string | null,
        send: TestRunSender = this.deps.sendToRenderer,
        ownerId = 0,
    ): Promise<TestRunResult> {
        // Discovery reads project manifests from disk, so it runs asynchronously to
        // avoid blocking the main-process event loop. A renderer can cancel queued
        // runs in the same tick it dispatches them, so the run must already count as
        // pending here (before discovery yields) or stopAll() would miss it and the
        // run would never be reported as "stopped before it started". Every outcome
        // below releases the slot again; the helper keeps that bookkeeping in one
        // place so the counter can never drift across the early-return paths.
        const runGeneration = this.stopGenerationByOwner.get(ownerId) ?? 0;
        this.incrementPendingRun(ownerId);

        let discovery: TestDiscoveryResult;
        try {
            discovery = await this.discover(folderPath);
        } catch (err) {
            // A manifest read can fail when the folder is deleted mid-discovery. Honor
            // the pending bump before propagating so stopAll() does not keep reporting
            // a run that never existed.
            this.decrementPendingRun(ownerId);
            throw err;
        }

        const provider = discovery.providers.find(
            (candidate) => candidate.id === providerId,
        );
        if (!provider) {
            this.decrementPendingRun(ownerId);
            return {
                ok: false,
                message: "Test provider is no longer available.",
                runId: null,
                provider: null,
                targetId: targetId ?? null,
            };
        }

        const target = targetId
            ? discovery.items.find((item) => item.id === targetId)
            : null;
        if (targetId && !target) {
            this.decrementPendingRun(ownerId);
            return {
                ok: false,
                message: "Test target is no longer available.",
                runId: null,
                provider,
                targetId,
            };
        }

        const runId = `${Date.now()}:${Math.random().toString(16).slice(2)}`;
        const { command, args } = this.getProviderCommand(provider, target);
        let env: NodeJS.ProcessEnv;
        try {
            env = await (
                this.deps.getSpawnEnvironment ??
                getDeveloperToolSpawnEnvironment
            )();
        } finally {
            // Once the spawn environment is resolved the run leaves the pending
            // bucket: from here on stopAll() reaches it through activeRuns instead.
            this.decrementPendingRun(ownerId);
        }
        if (runGeneration !== (this.stopGenerationByOwner.get(ownerId) ?? 0)) {
            return {
                ok: false,
                message: `${target?.label ?? provider.label} was stopped before it started.`,
                runId: null,
                provider,
                targetId: target?.id ?? null,
            };
        }
        const child = spawn(command, args, {
            cwd: provider.rootPath,
            env,
            detached: process.platform !== "win32",
            windowsHide: true,
        });
        this.activeRuns.set(runId, { child, ownerId });
        this.runStartedAt.set(runId, Date.now());

        this.sendOutput(send, {
            runId,
            providerId: provider.id,
            label: target?.label ?? provider.label,
            rootPath: provider.rootPath,
            stream: "system",
            line: provider.rootPath,
        });
        this.sendOutput(send, {
            runId,
            providerId: provider.id,
            label: target?.label ?? provider.label,
            rootPath: provider.rootPath,
            stream: "system",
            line: `$ ${[command, ...args].join(" ")}`,
        });

        const stream = (name: "stdout" | "stderr", chunk: Buffer) => {
            for (const line of chunk.toString("utf-8").split(/\r?\n/)) {
                if (!line.trim()) continue;
                this.sendOutput(send, {
                    runId,
                    providerId: provider.id,
                    label: target?.label ?? provider.label,
                    rootPath: provider.rootPath,
                    stream: name,
                    line,
                });
            }
        };

        child.stdout.on("data", (chunk: Buffer) => stream("stdout", chunk));
        child.stderr.on("data", (chunk: Buffer) => stream("stderr", chunk));
        let hasFinished = false;
        const finish = (
            exitCode: number | null,
            signal: NodeJS.Signals | null,
        ) => {
            if (hasFinished) return;
            hasFinished = true;
            const wasStopping = this.stoppingRuns.delete(runId);
            this.activeRuns.delete(runId);
            const startedAt = this.runStartedAt.get(runId) ?? Date.now();
            this.runStartedAt.delete(runId);
            this.sendFinished(send, {
                runId,
                providerId: provider.id,
                label: target?.label ?? provider.label,
                rootPath: provider.rootPath,
                exitCode,
                signal,
                durationMs: Date.now() - startedAt,
                status:
                    wasStopping || signal
                        ? "stopped"
                        : exitCode === 0
                          ? "passed"
                          : "failed",
            });
        };

        // A failed spawn emits `error` instead of throwing from spawn(). Without an
        // error listener Node treats ENOENT as an uncaught exception and terminates
        // Electron's main process. Reporting it through the test panel keeps Axon
        // alive and gives the user the actual missing command and recovered PATH.
        child.on("error", (err) => {
            this.sendOutput(send, {
                runId,
                providerId: provider.id,
                label: target?.label ?? provider.label,
                rootPath: provider.rootPath,
                stream: "stderr",
                line: `Could not start ${command}: ${err.message}`,
            });
            finish(null, null);
        });
        child.on("close", finish);

        return {
            ok: true,
            message: `Started ${target?.label ?? provider.label}.`,
            runId,
            provider,
            label: target?.label ?? provider.label,
            targetId: target?.id ?? null,
        };
    }

    private incrementPendingRun(ownerId: number) {
        this.pendingRunCountByOwner.set(
            ownerId,
            (this.pendingRunCountByOwner.get(ownerId) ?? 0) + 1,
        );
    }

    private decrementPendingRun(ownerId: number) {
        const remaining = (this.pendingRunCountByOwner.get(ownerId) ?? 1) - 1;
        if (remaining > 0) this.pendingRunCountByOwner.set(ownerId, remaining);
        else this.pendingRunCountByOwner.delete(ownerId);
    }

    stop(runId: string, ownerId?: number): TestStopResult {
        const run = this.activeRuns.get(runId);
        if (!run || (ownerId !== undefined && run.ownerId !== ownerId)) {
            return {
                ok: true,
                message: `No active test run matches ${runId}.`,
                stopped: 0,
            };
        }
        if (this.stoppingRuns.has(runId)) {
            return {
                ok: true,
                message: `Test run ${runId} is already stopping.`,
                stopped: 0,
            };
        }
        // Mark stopping before terminating so the close handler reports the run
        // as stopped instead of failed even when the exit code is non-zero.
        this.stoppingRuns.add(runId);
        this.terminateProcessTree(runId, run.child);
        return {
            ok: true,
            message: "Stopped 1 active test run.",
            stopped: 1,
        };
    }

    stopAll(ownerId?: number): TestStopResult {
        const owners = new Set<number>();
        if (ownerId !== undefined) {
            owners.add(ownerId);
        } else {
            for (const pendingOwner of this.pendingRunCountByOwner.keys()) {
                owners.add(pendingOwner);
            }
            for (const run of this.activeRuns.values()) owners.add(run.ownerId);
        }
        for (const owner of owners) {
            this.stopGenerationByOwner.set(
                owner,
                (this.stopGenerationByOwner.get(owner) ?? 0) + 1,
            );
        }

        const pending = [...owners].reduce(
            (count, owner) =>
                count + (this.pendingRunCountByOwner.get(owner) ?? 0),
            0,
        );
        let stopped = pending;
        for (const [runId, run] of this.activeRuns) {
            if (!owners.has(run.ownerId)) continue;
            if (this.stoppingRuns.has(runId)) continue;
            this.stoppingRuns.add(runId);
            this.terminateProcessTree(runId, run.child);
            stopped += 1;
        }
        return {
            ok: true,
            message:
                stopped === 0
                    ? "No test runs are active."
                    : `Stopped ${stopped} active test run${stopped === 1 ? "" : "s"}.`,
            stopped,
        };
    }

    private terminateProcessTree(
        runId: string,
        child: ChildProcessWithoutNullStreams,
    ) {
        const pid = child.pid;
        if (!pid) {
            child.kill();
            return;
        }
        if (process.platform === "win32") {
            const killer = spawn(
                "taskkill",
                ["/pid", String(pid), "/t", "/f"],
                { stdio: "ignore", windowsHide: true },
            );
            const fallback = () => {
                if (this.activeRuns.get(runId)?.child === child) child.kill();
            };
            killer.once("error", fallback);
            killer.once("close", (code) => {
                if (code !== 0) fallback();
            });
            return;
        }

        try {
            process.kill(-pid, "SIGTERM");
        } catch {
            child.kill("SIGTERM");
        }
        const forceTimer = setTimeout(() => {
            if (this.activeRuns.get(runId)?.child !== child) return;
            try {
                process.kill(-pid, "SIGKILL");
            } catch {
                child.kill("SIGKILL");
            }
        }, 1500);
        forceTimer.unref();
    }
}
