/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect, useRef, useState } from "react";
import type {
    PlanningBoardItem,
    SavePlanningBoardItemInput,
} from "@axon-editor/shared/planning/planning";

// Board item state for every canvas surface (sidebar board, board tab,
// fullscreen). Writes are optimistic: a stroke must appear the moment the
// pointer lifts, and a failed write drops back out instead of leaving a
// shape the database never stored.
//
// New rows carry this id prefix until SQLite assigns the real one; the prefix
// is what lets delete and refresh tell unsaved rows from stored rows.
const PENDING_ITEM_PREFIX = "pending-";
// Enough history for a long sketching session without keeping every old image
// data URL alive forever.
const MAX_HISTORY_ENTRIES = 100;

interface BoardHistoryEntry {
    before: PlanningBoardItem | null;
    after: PlanningBoardItem | null;
}

function sameSnapshot(
    left: PlanningBoardItem | null,
    right: PlanningBoardItem | null,
) {
    if (!left || !right) return false;
    return (
        left.kind === right.kind &&
        JSON.stringify(left.payload) === JSON.stringify(right.payload)
    );
}

export function useBoardItems(folderPath: string | null) {
    const [items, setItems] = useState<PlanningBoardItem[]>([]);
    // The ref mirrors the latest list synchronously so history snapshots capture
    // the item before an optimistic update before React commits the next render.
    const itemsRef = useRef<PlanningBoardItem[]>([]);
    const undoStackRef = useRef<BoardHistoryEntry[]>([]);
    const redoStackRef = useRef<BoardHistoryEntry[]>([]);
    const [, setHistoryVersion] = useState(0);
    // A stroke erased before its save resolves would resurrect when the save
    // lands; the pending id is remembered here and dropped server-side then.
    const discardedPendingIdsRef = useRef<Set<string>>(new Set());

    const commitItems = useCallback(
        (update: (current: PlanningBoardItem[]) => PlanningBoardItem[]) => {
            const next = update(itemsRef.current);
            itemsRef.current = next;
            setItems(next);
        },
        [],
    );

    const bumpHistory = useCallback(() => {
        setHistoryVersion((version) => version + 1);
    }, []);

    const clearHistory = useCallback(() => {
        undoStackRef.current = [];
        redoStackRef.current = [];
        bumpHistory();
    }, [bumpHistory]);

    const recordHistory = useCallback(
        (entry: BoardHistoryEntry) => {
            if (
                entry.before &&
                entry.after &&
                sameSnapshot(entry.before, entry.after)
            ) {
                return;
            }
            undoStackRef.current.push(entry);
            if (undoStackRef.current.length > MAX_HISTORY_ENTRIES) {
                undoStackRef.current.shift();
            }
            // A new edit invalidates any redo branch that was waiting for redo.
            redoStackRef.current = [];
            bumpHistory();
        },
        [bumpHistory],
    );

    useEffect(() => {
        clearHistory();
        if (!folderPath) {
            // No workspace means no board: clearing here prevents the previous
            // workspace's items from lingering against the next folder.
            commitItems(() => []);
            return;
        }
        let active = true;
        void window.axon.listBoardItems(folderPath).then((next) => {
            // The active flag drops a slow response from a folder the user already
            // left so stale items cannot paint over the current board.
            if (active) commitItems(() => next);
        });
        return () => {
            active = false;
        };
    }, [clearHistory, commitItems, folderPath]);

    useEffect(() => {
        if (!folderPath) return;
        let active = true;
        const cleanup = window.axon.onPlanningChanged((event) => {
            if (event.folderPath !== folderPath) return;
            // Every surface and the agent write straight to SQLite, so reload rows
            // as soon as the main process announces a change. Pending optimistic
            // rows stay appended until their own insert resolves.
            void window.axon.listBoardItems(folderPath).then((next) => {
                if (!active) return;
                commitItems((current) => {
                    const pending = current.filter((item) =>
                        item.id.startsWith(PENDING_ITEM_PREFIX),
                    );
                    // Rows still waiting on their own insert have no database id yet.
                    // Keeping them after the refreshed list stops an agent edit from
                    // erasing a stroke the user just drew.
                    return [...next, ...pending];
                });
            });
        });
        return () => {
            active = false;
            cleanup();
        };
    }, [commitItems, folderPath]);

    const saveItem = async (input: SavePlanningBoardItemInput) => {
        if (!folderPath) return;
        const before = input.id
            ? (itemsRef.current.find((item) => item.id === input.id) ?? null)
            : null;
        // New items get a temporary client id so React can render them before
        // SQLite assigns the real row id. Edits keep their id and replace in place.
        const pendingId =
            input.id ?? `${PENDING_ITEM_PREFIX}${crypto.randomUUID()}`;
        const optimistic = {
            id: pendingId,
            kind: input.kind,
            payload: input.payload,
            createdAt: "",
            updatedAt: "",
        } as PlanningBoardItem;
        if (input.id) {
            // Edits swap only the matching row, preserving list order while the
            // save is in flight.
            commitItems((current) =>
                current.map((item) =>
                    item.id === input.id ? optimistic : item,
                ),
            );
        } else {
            // New items append at the end so older strokes stay below newer ones
            // in the shared SVG layer.
            commitItems((current) => [...current, optimistic]);
        }
        try {
            const saved = await window.axon.saveBoardItem(folderPath, input);
            if (discardedPendingIdsRef.current.delete(pendingId)) {
                // The user erased the item before its insert resolved; delete the
                // newly created row now so it never reappears on reload.
                await window.axon.deleteBoardItem(folderPath, saved.id);
                return;
            }
            if (input.id) {
                // Edits keep their id, so the save response and any concurrent refresh
                // target the same row and replacing in place cannot duplicate it.
                commitItems((current) =>
                    current.map((item) =>
                        item.id === pendingId ? saved : item,
                    ),
                );
                recordHistory({ before, after: saved });
                return;
            }
            commitItems((current) => {
                const withoutPending = current.filter(
                    (item) => item.id !== pendingId,
                );
                // A change broadcast can land between the database commit and this
                // promise resolving, adding saved.id while the optimistic pending row
                // is still present. Collapse both into one row instead of showing two.
                const hasSaved = withoutPending.some(
                    (item) => item.id === saved.id,
                );
                return hasSaved
                    ? withoutPending.map((item) =>
                          item.id === saved.id ? saved : item,
                      )
                    : [...withoutPending, saved];
            });
            recordHistory({ before: null, after: saved });
        } catch {
            // The database rejected the write (for example a malformed payload):
            // drop the optimistic row instead of showing geometry that was never
            // persisted. Edits restore the prior payload so the canvas matches disk.
            if (input.id && before) {
                commitItems((current) =>
                    current.map((item) =>
                        item.id === pendingId ? before : item,
                    ),
                );
            } else {
                commitItems((current) =>
                    current.filter((item) => item.id !== pendingId),
                );
            }
        }
    };

    const deleteItem = async (id: string) => {
        if (!folderPath) return;
        if (id.startsWith(PENDING_ITEM_PREFIX)) {
            // A pending item has no row yet; remember its temporary id so the
            // insert handler above deletes the row once it learns the real id.
            discardedPendingIdsRef.current.add(id);
            commitItems((current) => current.filter((item) => item.id !== id));
            return;
        }
        const before = itemsRef.current.find((item) => item.id === id) ?? null;
        commitItems((current) => current.filter((item) => item.id !== id));
        if (before) recordHistory({ before, after: null });
        try {
            await window.axon.deleteBoardItem(folderPath, id);
        } catch {
            // The row survives a failed delete and reappears on the next load;
            // an eraser that silently misses once beats a blocking error toast.
        }
    };

    const applyHistorySide = useCallback(
        async (
            target: PlanningBoardItem | null,
            fallback: PlanningBoardItem | null,
        ) => {
            if (!folderPath) return;
            if (target) {
                commitItems((current) => {
                    const exists = current.some(
                        (item) => item.id === target.id,
                    );
                    return exists
                        ? current.map((item) =>
                              item.id === target.id ? target : item,
                          )
                        : [...current, target];
                });
                try {
                    // Re-saving with the same id restores the payload in SQLite; the
                    // returned row replaces the optimistic copy with fresh timestamps.
                    const input = {
                        id: target.id,
                        kind: target.kind,
                        payload: target.payload,
                    } as SavePlanningBoardItemInput;
                    const saved = await window.axon.saveBoardItem(
                        folderPath,
                        input,
                    );
                    commitItems((current) =>
                        current.map((item) =>
                            item.id === saved.id ? saved : item,
                        ),
                    );
                } catch {
                    // A failed undo leaves the optimistic copy; the next refresh
                    // reconciles it from SQLite.
                }
                return;
            }
            if (!fallback) return;
            commitItems((current) =>
                current.filter((item) => item.id !== fallback.id),
            );
            try {
                await window.axon.deleteBoardItem(folderPath, fallback.id);
            } catch {
                // Same reconciliation rule as deleteItem above.
            }
        },
        [commitItems, folderPath],
    );

    const undo = useCallback(() => {
        const entry = undoStackRef.current.pop();
        if (!entry) return;
        redoStackRef.current.push(entry);
        bumpHistory();
        void applyHistorySide(entry.before, entry.after);
    }, [applyHistorySide, bumpHistory]);

    const redo = useCallback(() => {
        const entry = redoStackRef.current.pop();
        if (!entry) return;
        undoStackRef.current.push(entry);
        bumpHistory();
        void applyHistorySide(entry.after, entry.before);
    }, [applyHistorySide, bumpHistory]);

    return {
        items,
        saveItem,
        deleteItem,
        undo,
        redo,
        canUndo: undoStackRef.current.length > 0,
        canRedo: redoStackRef.current.length > 0,
    };
}
