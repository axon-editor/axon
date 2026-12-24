/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import {
    type PlanningBoardItem,
    type PlanningBoardItemKind,
    type PlanningBoardItemPayload,
    type PlanningDocument,
    type PlanningDocumentKind,
    type SavePlanningBoardItemInput,
    type SavePlanningDocumentInput,
} from "../../../shared/planning/planning";
import { planningDatabasePath } from "../paths/planningStoragePath";

type SqliteModule = typeof import("node:sqlite");

const loadSqlite = () =>
    process.getBuiltinModule("node:sqlite") as SqliteModule | undefined;

const VALID_KINDS: PlanningDocumentKind[] = [
    "architecture",
    "decision",
    "task",
    "note",
];

function assertDocumentInput(input: SavePlanningDocumentInput) {
    if (!VALID_KINDS.includes(input.kind))
        throw new Error("Invalid planning document kind.");
    if (!input.title.trim())
        throw new Error("Planning document title is required.");
    if (input.title.length > 240)
        throw new Error("Planning document title is too long.");
}

export class PlanningDatabase {
    list(folderPath: string): PlanningDocument[] {
        return this.withDatabase(folderPath, (database) =>
            database
                .prepare(
                    "select id, kind, title, content, pinned, board_x as boardX, board_y as boardY, created_at as createdAt, updated_at as updatedAt from documents order by pinned desc, updated_at desc",
                )
                .all()
                .map((row) =>
                    normalizeDocument(row as Record<string, unknown>),
                ),
        );
    }

    save(
        folderPath: string,
        input: SavePlanningDocumentInput,
    ): PlanningDocument {
        assertDocumentInput(input);
        return this.withDatabase(folderPath, (database) => {
            const now = new Date().toISOString();
            const id = input.id?.trim() || randomUUID();
            const existing = database
                .prepare(
                    "select created_at as createdAt from documents where id = ?",
                )
                .get(id) as { createdAt?: string } | undefined;
            const createdAt = existing?.createdAt ?? now;
            database
                .prepare(
                    "insert into documents (id, kind, title, content, pinned, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?) on conflict(id) do update set kind=excluded.kind, title=excluded.title, content=excluded.content, pinned=excluded.pinned, updated_at=excluded.updated_at",
                )
                .run(
                    id,
                    input.kind,
                    input.title.trim(),
                    input.content,
                    input.pinned ? 1 : 0,
                    createdAt,
                    now,
                );
            return normalizeDocument(
                database
                    .prepare(
                        "select id, kind, title, content, pinned, board_x as boardX, board_y as boardY, created_at as createdAt, updated_at as updatedAt from documents where id = ?",
                    )
                    .get(id) as Record<string, unknown>,
            );
        });
    }

    delete(folderPath: string, id: string) {
        if (!id.trim()) return false;
        return this.withDatabase(
            folderPath,
            (database) =>
                database.prepare("delete from documents where id = ?").run(id)
                    .changes > 0,
        );
    }

    moveCard(folderPath: string, id: string, x: number, y: number) {
        if (!id.trim()) return false;
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        return this.withDatabase(
            folderPath,
            (database) =>
                // updated_at stays untouched on purpose: it orders the conversation
                // list, and dragging a card is layout work, not a content edit.
                database
                    .prepare(
                        "update documents set board_x = ?, board_y = ? where id = ?",
                    )
                    .run(x, y, id).changes > 0,
        );
    }

    listItems(folderPath: string): PlanningBoardItem[] {
        return this.withDatabase(folderPath, (database) =>
            database
                .prepare(
                    // Oldest first keeps z-order stable across reloads: later drawn items
                    // append after earlier ones and therefore paint on top.
                    "select id, kind, payload, created_at as createdAt, updated_at as updatedAt from board_items order by created_at asc",
                )
                .all()
                .map((row) => normalizeItem(row as Record<string, unknown>)),
        );
    }

    saveItem(
        folderPath: string,
        input: SavePlanningBoardItemInput,
    ): PlanningBoardItem {
        return this.withDatabase(folderPath, (database) => {
            const now = new Date().toISOString();
            // A missing id starts a new row; an explicit id updates in place,
            // preserving createdAt so z-order does not jump when an item is moved.
            const id = input.id?.trim() || randomUUID();
            const existing = database
                .prepare(
                    "select created_at as createdAt from board_items where id = ?",
                )
                .get(id) as { createdAt?: string } | undefined;
            const createdAt = existing?.createdAt ?? now;
            // Upsert avoids a read-modify-write race when two rapid restyles arrive
            // for the same item; the later write wins and updated_at tracks it.
            database
                .prepare(
                    "insert into board_items (id, kind, payload, created_at, updated_at) values (?, ?, ?, ?, ?) on conflict(id) do update set kind=excluded.kind, payload=excluded.payload, updated_at=excluded.updated_at",
                )
                .run(
                    id,
                    input.kind,
                    JSON.stringify(input.payload),
                    createdAt,
                    now,
                );
            // Re-read the row so the renderer gets the stored createdAt/updatedAt
            // instead of the optimistic blanks it sent with the input.
            return normalizeItem(
                database
                    .prepare(
                        "select id, kind, payload, created_at as createdAt, updated_at as updatedAt from board_items where id = ?",
                    )
                    .get(id) as Record<string, unknown>,
            );
        });
    }

    deleteItem(folderPath: string, id: string) {
        // Empty ids cannot match a row; short-circuiting saves opening SQLite for
        // a request that is guaranteed to delete nothing.
        if (!id.trim()) return false;
        return this.withDatabase(
            folderPath,
            (database) =>
                database.prepare("delete from board_items where id = ?").run(id)
                    .changes > 0,
        );
    }

    private withDatabase<T>(
        folderPath: string,
        callback: (database: DatabaseSync) => T,
    ) {
        const sqlite = loadSqlite();
        if (!sqlite)
            throw new Error(
                "Axon Planning requires a Node runtime with SQLite support.",
            );

        const databasePath = planningDatabasePath(folderPath);
        const database = new sqlite.DatabaseSync(databasePath);
        try {
            fs.chmodSync(databasePath, 0o600);
            database.exec("pragma journal_mode = wal;");
            database.exec(`
        create table if not exists documents (
          id text primary key,
          kind text not null,
          title text not null,
          content text not null default '',
          pinned integer not null default 0,
          created_at text not null,
          updated_at text not null
        );
      `);
            // create table if not exists never alters an existing workspace, and
            // workspaces created before the board existed predate these columns, so
            // add them guarded by table_info instead of failing on alter.
            const existingColumns = new Set(
                (
                    database
                        .prepare("pragma table_info(documents)")
                        .all() as Array<{ name: string }>
                ).map((column) => column.name),
            );
            if (!existingColumns.has("board_x")) {
                database.exec("alter table documents add column board_x real");
            }
            if (!existingColumns.has("board_y")) {
                database.exec("alter table documents add column board_y real");
            }
            // Drawn items are a new table rather than columns on documents: one
            // card can hold many strokes and the payloads change independently.
            database.exec(`
        create table if not exists board_items (
          id text primary key,
          kind text not null,
          payload text not null,
          created_at text not null,
          updated_at text not null
        );
      `);
            return callback(database);
        } finally {
            database.close();
        }
    }
}

// Payloads are written by this process only, so a parse failure means the
// row was corrupted externally; throwing beats rendering a broken stroke.
function normalizeItem(row: Record<string, unknown>): PlanningBoardItem {
    const payload = JSON.parse(
        String(row.payload ?? ""),
    ) as PlanningBoardItemPayload;
    // The discriminated union ties kind to its payload type at compile time;
    // the row pair was written together by saveItem above.
    return {
        id: String(row.id ?? ""),
        kind: row.kind as PlanningBoardItemKind,
        payload,
        createdAt: String(row.createdAt ?? ""),
        updatedAt: String(row.updatedAt ?? ""),
    } as PlanningBoardItem;
}

function normalizeDocument(row: Record<string, unknown>): PlanningDocument {
    return {
        id: String(row.id ?? ""),
        kind: row.kind as PlanningDocumentKind,
        title: String(row.title ?? ""),
        content: String(row.content ?? ""),
        pinned: row.pinned === 1,
        boardX: typeof row.boardX === "number" ? row.boardX : null,
        boardY: typeof row.boardY === "number" ? row.boardY : null,
        createdAt: String(row.createdAt ?? ""),
        updatedAt: String(row.updatedAt ?? ""),
    };
}
