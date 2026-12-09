/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useState } from "react";
import { Target } from "lucide-react";
import type {
  PlanningDocument,
  PlanningDocumentKind,
} from "@axon-editor/shared/planning/planning";
import PlanningBoard from "./PlanningBoard";
import PlanningConversationHome from "./PlanningConversationHome";
import PlanningDeleteConfirmModal from "../modals/PlanningDeleteConfirmModal";

interface Props {
  folderPath: string | null;
  enabled: boolean;
}

type PlanningScreen = "conversations" | "board";

export default function PlanningSidebar({ folderPath, enabled }: Props) {
  const [documents, setDocuments] = useState<PlanningDocument[]>([]);
  const [screen, setScreen] = useState<PlanningScreen>("conversations");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [kind, setKind] = useState<PlanningDocumentKind>("note");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);

  useEffect(() => {
    if (!enabled || !folderPath) {
      setDocuments([]);
      setSelectedId(null);
      setScreen("conversations");
      return;
    }
    let active = true;
    void window.axon.listPlanningDocuments(folderPath).then((next) => {
      if (active) setDocuments(next);
    });
    return () => {
      active = false;
    };
  }, [enabled, folderPath]);

  const openDocument = (document: PlanningDocument) => {
    setSelectedId(document.id);
    setTitle(document.title);
    setContent(document.content);
    setKind(document.kind);
    setEditing(false);
    setSaveError(null);
    setScreen("board");
  };

  const createDocument = () => {
    setSelectedId(null);
    setTitle("New planning note");
    setContent("## Context\n\nDescribe the idea, constraint, or next step here.");
    setKind("note");
    setEditing(true);
    setSaveError(null);
    setScreen("board");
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
      setSaveError(error instanceof Error ? error.message : "Planning document could not be saved.");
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
    setScreen("conversations");
    setDeleteConfirmationOpen(false);
  };

  if (!enabled) return null;
  if (!folderPath) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-[11px] opacity-60">
        <Target size={22} strokeWidth={1.4} />
        <span>Open a workspace to start planning.</span>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--axon-sidebar-background)] text-[var(--axon-editor-foreground)]">
      {screen === "conversations" && (
        <PlanningConversationHome
          documents={documents}
          onCreate={createDocument}
          onOpen={openDocument}
        />
      )}
      {screen === "board" && (
        <PlanningBoard
          documents={documents}
          folderPath={folderPath}
          selectedId={selectedId}
          title={title}
          content={content}
          kind={kind}
          editing={editing}
          saving={saving}
          onBack={() => setScreen("conversations")}
          onCreate={createDocument}
          onSelect={openDocument}
          onTitleChange={setTitle}
          onContentChange={setContent}
          onKindChange={setKind}
          onEditingChange={setEditing}
          onSave={() => void saveDocument()}
          onRequestDelete={() => setDeleteConfirmationOpen(true)}
          saveError={saveError}
        />
      )}
      {deleteConfirmationOpen && selectedId && (
        <PlanningDeleteConfirmModal
          documentTitle={title}
          onCancel={() => setDeleteConfirmationOpen(false)}
          onConfirm={() => void deleteDocument()}
        />
      )}
    </div>
  );
}
