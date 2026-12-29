/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createStorageHost } from "./storageHost";

const temporaryRoots = new Set<string>();

const createDirectories = async () => {
    const userDataPath = await fs.mkdtemp(
        path.join(os.tmpdir(), "axon-storage-user-"),
    );
    const workspacePath = await fs.mkdtemp(
        path.join(os.tmpdir(), "axon-storage-workspace-"),
    );
    temporaryRoots.add(userDataPath);
    temporaryRoots.add(workspacePath);
    const host = createStorageHost({
        getUserDataPath: () => userDataPath,
    });
    return { host, userDataPath, workspacePath };
};

afterEach(async () => {
    for (const root of temporaryRoots) {
        await fs.rm(root, { recursive: true, force: true });
    }
    temporaryRoots.clear();
});

describe("StorageHost", () => {
    it("stores, reads, lists, deletes, and clears values", async () => {
        const { host, workspacePath } = await createDirectories();

        await expect(
            host.set("axon.a", workspacePath, {
                key: "recent",
                value: { file: "index.ts", line: 4 },
            }),
        ).resolves.toEqual({
            ok: true,
            message: "Stored value for recent.",
        });
        await expect(
            host.get("axon.a", workspacePath, { key: "recent" }),
        ).resolves.toEqual({
            ok: true,
            message: "Read stored value for recent.",
            found: true,
            value: { file: "index.ts", line: 4 },
        });
        await expect(
            host.keys("axon.a", workspacePath),
        ).resolves.toEqual({
            ok: true,
            message: "Listed 1 storage key.",
            keys: ["recent"],
        });
        await expect(
            host.get("axon.a", workspacePath, { key: "missing" }),
        ).resolves.toEqual({
            ok: true,
            message: "No stored value for missing.",
            found: false,
        });
        await expect(
            host.set("axon.a", workspacePath, {
                key: "__proto__",
                value: { safe: true },
            }),
        ).resolves.toMatchObject({ ok: true });
        await expect(
            host.get("axon.a", workspacePath, { key: "__proto__" }),
        ).resolves.toMatchObject({
            ok: true,
            found: true,
            value: { safe: true },
        });
        await expect(
            host.delete("axon.a", workspacePath, { key: "recent" }),
        ).resolves.toEqual({
            ok: true,
            message: "Deleted stored value for recent.",
        });
        await expect(
            host.delete("axon.a", workspacePath, { key: "recent" }),
        ).resolves.toEqual({
            ok: true,
            message: "No stored value for recent.",
        });
        await host.set("axon.a", workspacePath, {
            key: "keep",
            value: "value",
        });
        await expect(
            host.clear("axon.a", workspacePath),
        ).resolves.toEqual({
            ok: true,
            message: "Cleared extension storage.",
        });
        await expect(
            host.keys("axon.a", workspacePath),
        ).resolves.toEqual({
            ok: true,
            message: "Listed 0 storage keys.",
            keys: [],
        });
    });

    it("isolates extensions and workspace scopes", async () => {
        const { host, workspacePath } = await createDirectories();

        await host.set("axon.a", workspacePath, {
            key: "shared",
            scope: "global",
            value: "global-a",
        });
        await host.set("axon.b", workspacePath, {
            key: "shared",
            scope: "global",
            value: "global-b",
        });
        await host.set("axon.a", workspacePath, {
            key: "shared",
            scope: "workspace",
            value: "workspace-a",
        });

        await expect(
            host.get("axon.a", workspacePath, { key: "shared" }),
        ).resolves.toMatchObject({ found: true, value: "global-a" });
        await expect(
            host.get("axon.b", workspacePath, { key: "shared" }),
        ).resolves.toMatchObject({ found: true, value: "global-b" });
        await expect(
            host.get("axon.a", workspacePath, {
                key: "shared",
                scope: "workspace",
            }),
        ).resolves.toMatchObject({ found: true, value: "workspace-a" });
        await expect(
            host.get("axon.a", null, {
                key: "shared",
                scope: "workspace",
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Open a workspace before using workspace storage.",
            found: false,
        });
    });

    it("keeps sanitized extension ids inside the storage root", async () => {
        const { host, userDataPath, workspacePath } =
            await createDirectories();

        await expect(
            host.set("../escape", workspacePath, {
                key: "safe",
                value: true,
            }),
        ).resolves.toMatchObject({ ok: true });
        await expect(
            host.set("..", workspacePath, {
                key: "safe",
                value: true,
            }),
        ).resolves.toMatchObject({ ok: true });

        const rootEntries = await fs.readdir(userDataPath);
        expect(rootEntries).toEqual(["extension-storage"]);
        await expect(
            fs.access(path.join(userDataPath, "storage.json")),
        ).rejects.toThrow();
    });

    it("rejects invalid keys, scopes, and values", async () => {
        const { host, workspacePath } = await createDirectories();

        await expect(
            host.set("axon.a", workspacePath, {
                key: "",
                value: 1,
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Storage key is required.",
        });
        await expect(
            host.set("axon.a", workspacePath, {
                key: "x".repeat(257),
                value: 1,
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Storage key must be 256 characters or fewer.",
        });
        await expect(
            host.set("axon.a", workspacePath, {
                key: "bad\0key",
                value: 1,
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Storage key cannot contain null characters.",
        });
        await expect(
            host.set("axon.a", workspacePath, {
                key: "scope",
                scope: "session",
                value: 1,
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Storage scope must be global or workspace.",
        });
        await expect(
            host.set("axon.a", workspacePath, { key: "missing-value" }),
        ).resolves.toEqual({
            ok: false,
            message: "Storage value is required.",
        });
        await expect(
            host.set("axon.a", workspacePath, {
                key: "nan",
                value: Number.NaN,
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Storage numbers must be finite.",
        });
        await expect(
            host.set("axon.a", workspacePath, {
                key: "function",
                value: () => undefined,
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Storage value must be JSON-compatible.",
        });
        await expect(
            host.set("axon.a", workspacePath, {
                key: "date",
                value: new Date(),
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Storage value must be JSON-compatible.",
        });
        const circular: Record<string, unknown> = {};
        circular.self = circular;
        await expect(
            host.set("axon.a", workspacePath, {
                key: "circular",
                value: circular,
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Storage values cannot contain circular references.",
        });
        await expect(
            host.set("axon.a", workspacePath, {
                key: "large",
                value: "x".repeat(1024 * 1024 + 1),
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Storage value exceeds the 1 MiB limit.",
        });
    });

    it("reports corrupt storage files without overwriting them", async () => {
        const { host, userDataPath, workspacePath } =
            await createDirectories();
        const storageDirectory = path.join(
            userDataPath,
            "extension-storage",
            "axon.a",
        );
        await fs.mkdir(storageDirectory, { recursive: true });
        const storagePath = path.join(storageDirectory, "storage.json");
        await fs.writeFile(storagePath, "{broken", "utf8");

        await expect(
            host.get("axon.a", workspacePath, { key: "value" }),
        ).resolves.toEqual({
            ok: false,
            message: "The extension storage file is not valid JSON.",
            found: false,
        });
        await expect(
            host.set("axon.a", workspacePath, {
                key: "value",
                value: 1,
            }),
        ).resolves.toEqual({
            ok: false,
            message: "The extension storage file is not valid JSON.",
        });
        await expect(await fs.readFile(storagePath, "utf8")).toBe("{broken");

        await expect(
            host.clear("axon.a", workspacePath),
        ).resolves.toMatchObject({ ok: true });
        await expect(
            host.get("axon.a", workspacePath, { key: "value" }),
        ).resolves.toMatchObject({ ok: true, found: false });
    });

    it("serializes concurrent writes so no update is lost", async () => {
        const { host, workspacePath } = await createDirectories();

        await Promise.all(
            Array.from({ length: 20 }, (_, index) =>
                host.set("axon.a", workspacePath, {
                    key: `key-${index}`,
                    value: index,
                }),
            ),
        );
        const keysResult = await host.keys("axon.a", workspacePath);
        expect(keysResult.ok).toBe(true);
        expect(keysResult.keys).toHaveLength(20);
        const read = await host.get("axon.a", workspacePath, {
            key: "key-19",
        });
        expect(read).toMatchObject({ ok: true, found: true, value: 19 });
    });
});
