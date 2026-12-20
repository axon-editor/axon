/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Shared planning document state for every surface that shows planning cards:
// the sidebar conversation/board screens and the axon://planning/board tab.
// Extracted before the tab existed so both surfaces keep one save/delete
// implementation; screen navigation stays with each caller because the tab has
// no conversation list to return to.
import { useEffect, useState } from "react";
import type {
  PlanningDocument,
  PlanningDocumentKind,
} from "@axon-editor/shared/planning/planning";

const NEW_DOCUMENT_TITLE = "New planning note";
const NEW_DOCUMENT_BODY =
  "## Context\n\nDescribe the idea, constraint, or next step here.";
const SAVE_ERROR_FALLBACK = "Planning document could not be saved.";

export function usePlanningDocuments(folderPath: string | null) {
  const [documents, setDocuments] = useState<PlanningDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [kind, setKind] = useState<PlanningDocumentKind>("note");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);

  useEffect(() => {
    // A null path means no workspace or planning disabled: the previous
    // workspace's cards must not linger against the next folder. Responses
    // that arrive after a path switch are ignored via the active flag.
    if (!folderPath) {
      setDocuments([]);
      setSelectedId(null);
      return;
    }
    let active = true;
    void window.axon.listPlanningDocuments(folderPath).then((next) => {
      if (active) setDocuments(next);
    });
    return () => {
      active = false;
    };
  }, [folderPath]);

  const openDocument = (document: PlanningDocument) => {
    setSelectedId(document.id);
    setTitle(document.title);
    setContent(document.content);
    setKind(document.kind);
    setEditing(false);
    setSaveError(null);
  };

  const createDocument = () => {
    setSelectedId(null);
    setTitle(NEW_DOCUMENT_TITLE);
    setContent(NEW_DOCUMENT_BODY);
    setKind("note");
    setEditing(true);
    setSaveError(null);
  };

  const saveDocument = async () => {
    if (!folderPath || !title.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await window.axon.savePlanningDocument(folderPath, {
        id: selectedId ?? undefined,
        kind,
        title,
        content,
      });
      setDocuments((current) => [
        saved,
        ...current.filter((document) => document.id !== saved.id),
      ]);
      setSelectedId(saved.id);
      setEditing(false);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : SAVE_ERROR_FALLBACK,
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteDocument = async () => {
    if (!folderPath || !selectedId) return;
    await window.axon.deletePlanningDocument(folderPath, selectedId);
    setDocuments((current) =>
      current.filter((document) => document.id !== selectedId),
    );
    setSelectedId(null);
    setTitle("");
    setContent("");
    setDeleteConfirmationOpen(false);
  };

  // Optimistic so the card lands where the pointer dropped without waiting on
  // IPC. A failed write is not surfaced: the position reconciles on the next
  // list reload, and a toast for a layout tweak would be noise.
  const moveDocument = async (id: string, x: number, y: number) => {
    if (!folderPath) return;
    setDocuments((current) =>
      current.map((document) =>
        document.id === id ? { ...document, boardX: x, boardY: y } : document,
      ),
    );
    try {
      await window.axon.movePlanningCard(folderPath, id, x, y);
    } catch {
      // See above: reconcile on reload instead of interrupting the drag.
    }
  };

  return {
    documents,
    selectedId,
    title,
    content,
    kind,
    editing,
    saving,
    saveError,
    deleteConfirmationOpen,
    setTitle,
    setContent,
    setKind,
    setEditing,
    setDeleteConfirmationOpen,
    openDocument,
    createDocument,
    saveDocument,
    deleteDocument,
    moveDocument,
  };
}
