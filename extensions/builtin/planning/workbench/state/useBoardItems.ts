/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useRef, useState } from "react";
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

export function useBoardItems(folderPath: string | null) {
  const [items, setItems] = useState<PlanningBoardItem[]>([]);
  // A stroke erased before its save resolves would resurrect when the save
  // lands; the pending id is remembered here and dropped server-side then.
  const discardedPendingIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!folderPath) {
      // No workspace means no board: clearing here prevents the previous
      // workspace's items from lingering against the next folder.
      setItems([]);
      return;
    }
    let active = true;
    void window.axon.listBoardItems(folderPath).then((next) => {
      // The active flag drops a slow response from a folder the user already
      // left so stale items cannot paint over the current board.
      if (active) setItems(next);
    });
    return () => {
      active = false;
    };
  }, [folderPath]);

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
        setItems((current) => {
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
  }, [folderPath]);

  const saveItem = async (input: SavePlanningBoardItemInput) => {
    if (!folderPath) return;
    // New items get a temporary client id so React can render them before
    // SQLite assigns the real row id. Edits keep their id and replace in place.
    const pendingId = input.id ?? `${PENDING_ITEM_PREFIX}${crypto.randomUUID()}`;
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
      setItems((current) =>
        current.map((item) => (item.id === input.id ? optimistic : item)),
      );
    } else {
      // New items append at the end so older strokes stay below newer ones
      // in the shared SVG layer.
      setItems((current) => [...current, optimistic]);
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
        setItems((current) =>
          current.map((item) => (item.id === pendingId ? saved : item)),
        );
        return;
      }
      setItems((current) => {
        const withoutPending = current.filter((item) => item.id !== pendingId);
        // A change broadcast can land between the database commit and this
        // promise resolving, adding saved.id while the optimistic pending row
        // is still present. Collapse both into one row instead of showing two.
        const hasSaved = withoutPending.some((item) => item.id === saved.id);
        return hasSaved
          ? withoutPending.map((item) =>
              item.id === saved.id ? saved : item,
            )
          : [...withoutPending, saved];
      });
    } catch {
      // The database rejected the write (for example a malformed payload):
      // drop the optimistic row instead of showing geometry that was never
      // persisted.
      setItems((current) => current.filter((item) => item.id !== pendingId));
    }
  };

  const deleteItem = async (id: string) => {
    if (!folderPath) return;
    if (id.startsWith(PENDING_ITEM_PREFIX)) {
      // A pending item has no row yet; remember its temporary id so the
      // insert handler above deletes the row once it learns the real id.
      discardedPendingIdsRef.current.add(id);
      setItems((current) => current.filter((item) => item.id !== id));
      return;
    }
    setItems((current) => current.filter((item) => item.id !== id));
    try {
      await window.axon.deleteBoardItem(folderPath, id);
    } catch {
      // The row survives a failed delete and reappears on the next load;
      // an eraser that silently misses once beats a blocking error toast.
    }
  };

  return { items, saveItem, deleteItem };
}
