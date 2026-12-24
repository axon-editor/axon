/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import type { LocalHistorySnapshot } from "../../../shared/editor/history/localHistory";
import { localHistoryDatabasePath } from "../paths/localHistoryStoragePath";

type SqliteModule = typeof import("node:sqlite");
const loadSqlite = () =>
    process.getBuiltinModule("node:sqlite") as SqliteModule | undefined;

const MAX_SNAPSHOTS_PER_FILE = 80;

export class LocalHistoryDatabase {
    create(folderPath: string, filePath: string, content: string) {
        return this.withDatabase(folderPath, (database) => {
            const latest = database
                .prepare(
                    "select content from snapshots where file_path = ? order by created_at desc limit 1",
                )
                .get(filePath) as { content?: string } | undefined;
            if (latest?.content === content) return null;

            const snapshot: LocalHistorySnapshot = {
                id: randomUUID(),
                filePath,
                content,
                createdAt: new Date().toISOString(),
            };
            database
                .prepare(
                    "insert into snapshots (id, file_path, content, created_at) values (?, ?, ?, ?)",
                )
                .run(
                    snapshot.id,
                    snapshot.filePath,
                    snapshot.content,
                    snapshot.createdAt,
                );
            database
                .prepare(
                    "delete from snapshots where file_path = ? and id not in (select id from snapshots where file_path = ? order by created_at desc limit ?)",
                )
                .run(filePath, filePath, MAX_SNAPSHOTS_PER_FILE);
            return snapshot;
        });
    }

    list(folderPath: string, filePath: string) {
        return this.withDatabase(folderPath, (database) =>
            database
                .prepare(
                    "select id, file_path as filePath, content, created_at as createdAt from snapshots where file_path = ? order by created_at desc limit ?",
                )
                .all(filePath, MAX_SNAPSHOTS_PER_FILE)
                .map((row) =>
                    normalizeSnapshot(row as Record<string, unknown>),
                ),
        );
    }

    get(folderPath: string, filePath: string, id: string) {
        return this.withDatabase(folderPath, (database) => {
            const row = database
                .prepare(
                    "select id, file_path as filePath, content, created_at as createdAt from snapshots where file_path = ? and id = ?",
                )
                .get(filePath, id) as Record<string, unknown> | undefined;
            return row ? normalizeSnapshot(row) : null;
        });
    }

    private withDatabase<T>(
        folderPath: string,
        callback: (database: DatabaseSync) => T,
    ) {
        const sqlite = loadSqlite();
        if (!sqlite)
            throw new Error("Axon Local History requires SQLite support.");
        const databasePath = localHistoryDatabasePath(folderPath);
        const database = new sqlite.DatabaseSync(databasePath);
        try {
            fs.chmodSync(databasePath, 0o600);
            database.exec("pragma journal_mode = wal;");
            database.exec(`
        create table if not exists snapshots (
          id text primary key,
          file_path text not null,
          content text not null,
          created_at text not null
        );
        create index if not exists snapshots_file_created on snapshots(file_path, created_at desc);
      `);
            return callback(database);
        } finally {
            database.close();
        }
    }
}

function normalizeSnapshot(row: Record<string, unknown>): LocalHistorySnapshot {
    return {
        id: String(row.id ?? ""),
        filePath: String(row.filePath ?? ""),
        content: String(row.content ?? ""),
        createdAt: String(row.createdAt ?? ""),
    };
}
