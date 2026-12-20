/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import {
  type PlanningDocument,
  type PlanningDocumentKind,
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
  if (!VALID_KINDS.includes(input.kind)) throw new Error("Invalid planning document kind.");
  if (!input.title.trim()) throw new Error("Planning document title is required.");
  if (input.title.length > 240) throw new Error("Planning document title is too long.");
}

export class PlanningDatabase {
  list(folderPath: string): PlanningDocument[] {
    return this.withDatabase(folderPath, (database) =>
      database
        .prepare(
          "select id, kind, title, content, pinned, board_x as boardX, board_y as boardY, created_at as createdAt, updated_at as updatedAt from documents order by pinned desc, updated_at desc",
        )
        .all()
        .map((row) => normalizeDocument(row as Record<string, unknown>)),
    );
  }

  save(folderPath: string, input: SavePlanningDocumentInput): PlanningDocument {
    assertDocumentInput(input);
    return this.withDatabase(folderPath, (database) => {
      const now = new Date().toISOString();
      const id = input.id?.trim() || randomUUID();
      const existing = database
        .prepare("select created_at as createdAt from documents where id = ?")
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
    return this.withDatabase(folderPath, (database) =>
      database.prepare("delete from documents where id = ?").run(id).changes > 0,
    );
  }

  moveCard(folderPath: string, id: string, x: number, y: number) {
    if (!id.trim()) return false;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    return this.withDatabase(folderPath, (database) =>
      // updated_at stays untouched on purpose: it orders the conversation
      // list, and dragging a card is layout work, not a content edit.
      database
        .prepare("update documents set board_x = ?, board_y = ? where id = ?")
        .run(x, y, id).changes > 0,
    );
  }

  private withDatabase<T>(folderPath: string, callback: (database: DatabaseSync) => T) {
    const sqlite = loadSqlite();
    if (!sqlite) throw new Error("Axon Planning requires a Node runtime with SQLite support.");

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
        (database.prepare("pragma table_info(documents)").all() as Array<{ name: string }>).map(
          (column) => column.name,
        ),
      );
      if (!existingColumns.has("board_x")) {
        database.exec("alter table documents add column board_x real");
      }
      if (!existingColumns.has("board_y")) {
        database.exec("alter table documents add column board_y real");
      }
      return callback(database);
    } finally {
      database.close();
    }
  }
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
