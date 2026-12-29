/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import fs from "fs";
import path from "path";
import {
    type TaskFinishedEvent,
    type TaskOutputEvent,
    type TaskRunResult,
    type WorkspaceTask,
} from "../../shared/extensions/tasks";
import { getDeveloperToolSpawnEnvironment } from "../process/environment";

interface TaskManagerDependencies {
    sendToRenderer: (channel: string, payload?: unknown) => void;
    getSpawnEnvironment?: () => Promise<NodeJS.ProcessEnv>;
}

type TaskRunSender = (channel: string, payload?: unknown) => void;

interface ActiveTask {
    child: ChildProcessWithoutNullStreams;
    ownerId: number;
}

export class TaskManager {
    private readonly activeTasks = new Map<string, ActiveTask>();

    constructor(private readonly deps: TaskManagerDependencies) {}

    async getWorkspaceTasks(folderPath: string): Promise<WorkspaceTask[]> {
        const tasks: WorkspaceTask[] = [];

        if (fs.existsSync(path.join(folderPath, "package.json"))) {
            try {
                const packageJsonPath = path.join(folderPath, "package.json");
                // Listing tasks reads the workspace manifest from disk. Doing it
                // asynchronously keeps the main-process event loop free so the renderer
                // can still open files while the tasks panel first fills in.
                const raw = await fs.promises.readFile(
                    packageJsonPath,
                    "utf-8",
                );
                const packageJson = JSON.parse(raw) as {
                    scripts?: Record<string, string>;
                };

                if (packageJson.scripts) {
                    for (const [name] of Object.entries(packageJson.scripts)) {
                        tasks.push({
                            id: `npm:${name}`,
                            kind: "npm",
                            label: `npm run ${name}`,
                            detail: `Run the ${name} npm script`,
                        });
                    }
                }
            } catch {
                // Invalid package.json should not break the task list. Axon keeps the
                // workspace usable and simply omits npm tasks until the file is valid.
            }
        }

        if (fs.existsSync(path.join(folderPath, "go.mod"))) {
            tasks.push(
                {
                    id: "go:test",
                    kind: "go",
                    label: "go test",
                    detail: "Run Go tests",
                },
                {
                    id: "go:build",
                    kind: "go",
                    label: "go build",
                    detail: "Build the Go module",
                },
            );
        }

        if (fs.existsSync(path.join(folderPath, "Cargo.toml"))) {
            tasks.push(
                {
                    id: "cargo:test",
                    kind: "cargo",
                    label: "cargo test",
                    detail: "Run Cargo tests",
                },
                {
                    id: "cargo:build",
                    kind: "cargo",
                    label: "cargo build",
                    detail: "Build the Cargo package",
                },
            );
        }

        return tasks;
    }

    private getTaskCommand(task: WorkspaceTask) {
        if (task.kind === "npm") {
            const scriptName = task.id.slice("npm:".length);
            return {
                command: process.platform === "win32" ? "npm.cmd" : "npm",
                args: ["run", scriptName],
            };
        }

        if (task.id === "go:test")
            return { command: "go", args: ["test", "./..."] };
        if (task.id === "go:build") {
            return { command: "go", args: ["build", "./..."] };
        }
        if (task.id === "cargo:test")
            return { command: "cargo", args: ["test"] };
        return { command: "cargo", args: ["build"] };
    }

    private sendTaskOutput(send: TaskRunSender, event: TaskOutputEvent) {
        send("task:output", event);
    }

    private sendTaskFinished(send: TaskRunSender, event: TaskFinishedEvent) {
        send("task:finished", event);
    }

    private streamTaskOutput(
        runId: string,
        task: WorkspaceTask,
        stream: "stdout" | "stderr",
        chunk: Buffer,
        buffer: { value: string },
        send: TaskRunSender,
    ) {
        buffer.value += chunk.toString();
        const lines = buffer.value.split(/\r?\n/);
        buffer.value = lines.pop() ?? "";

        for (const line of lines) {
            if (!line.trim()) continue;
            this.sendTaskOutput(send, {
                runId,
                taskId: task.id,
                label: task.label,
                stream,
                line,
            });
        }
    }

    async startWorkspaceTask(
        folderPath: string,
        taskId: string,
        send: TaskRunSender = this.deps.sendToRenderer,
        ownerId = 0,
    ): Promise<TaskRunResult> {
        // The renderer sends only a task id. I re-detect the task right before
        // execution so stale UI state cannot run a command that no longer belongs to
        // the current workspace after package.json or the folder changes.
        const task = (await this.getWorkspaceTasks(folderPath)).find(
            (candidate) => candidate.id === taskId,
        );
        if (!task) {
            throw new Error("Task is no longer available in this workspace.");
        }

        const runId = `${Date.now()}:${Math.random().toString(16).slice(2)}`;
        const { command, args } = this.getTaskCommand(task);
        const env = await (
            this.deps.getSpawnEnvironment ?? getDeveloperToolSpawnEnvironment
        )();
        // spawn gives us streaming stdout/stderr, which is the important behavior for
        // build tools. execFile would only return after the command ends, making the
        // Output panel feel frozen during long tests or builds.
        const child = spawn(command, args, {
            cwd: folderPath,
            env,
        });
        const stdoutBuffer = { value: "" };
        const stderrBuffer = { value: "" };

        this.activeTasks.set(runId, { child, ownerId });
        this.sendTaskOutput(send, {
            runId,
            taskId: task.id,
            label: task.label,
            stream: "system",
            line: `$ ${[command, ...args].join(" ")}`,
        });

        child.stdout.on("data", (chunk: Buffer) => {
            this.streamTaskOutput(
                runId,
                task,
                "stdout",
                chunk,
                stdoutBuffer,
                send,
            );
        });
        child.stderr.on("data", (chunk: Buffer) => {
            this.streamTaskOutput(
                runId,
                task,
                "stderr",
                chunk,
                stderrBuffer,
                send,
            );
        });
        child.on("error", (err) => {
            this.sendTaskOutput(send, {
                runId,
                taskId: task.id,
                label: task.label,
                stream: "stderr",
                line: err.message,
            });
        });
        child.on("close", (exitCode, signal) => {
            if (stdoutBuffer.value.trim()) {
                this.sendTaskOutput(send, {
                    runId,
                    taskId: task.id,
                    label: task.label,
                    stream: "stdout",
                    line: stdoutBuffer.value.trimEnd(),
                });
            }
            if (stderrBuffer.value.trim()) {
                this.sendTaskOutput(send, {
                    runId,
                    taskId: task.id,
                    label: task.label,
                    stream: "stderr",
                    line: stderrBuffer.value.trimEnd(),
                });
            }
            this.activeTasks.delete(runId);
            this.sendTaskFinished(send, {
                runId,
                taskId: task.id,
                label: task.label,
                exitCode,
                signal,
            });
        });

        return { runId, task };
    }

    stop(runId: string, ownerId?: number) {
        const task = this.activeTasks.get(runId);
        if (!task) return false;
        // Owner checks prevent one renderer from killing another window's task
        // run when run ids leak through logs or copied diagnostics.
        if (ownerId !== undefined && task.ownerId !== ownerId) return false;
        if (!task.child.killed) task.child.kill();
        this.activeTasks.delete(runId);
        return true;
    }

    stopAll(ownerId?: number) {
        // Tasks are child processes owned by Axon. If the app quits while a build is
        // still running, leaving those processes alive would make the Output panel
        // lie on the next launch and could keep project tools running in the
        // background without a visible owner.
        for (const runId of [...this.activeTasks.keys()]) {
            this.stop(runId, ownerId);
        }
    }
}
