/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useState } from "react";
import { Target } from "lucide-react";
import type { PlanningDocument } from "@axon-editor/shared/planning/planning";
import PlanningBoard from "./PlanningBoard";
import PlanningConversationHome from "./PlanningConversationHome";
import PlanningDeleteConfirmModal from "../modals/PlanningDeleteConfirmModal";
import { usePlanningDocuments } from "@axon-builtin-planning/state/usePlanningDocuments";
import { AXON_PLANNING_BOARD_TAB_PATH } from "@axon-builtin-planning/boardTab/model/boardTabPath";

interface Props {
  folderPath: string | null;
  enabled: boolean;
  onFileSelect: (path: string) => void;
}

type PlanningScreen = "conversations" | "board";

export default function PlanningSidebar({
  folderPath,
  enabled,
  onFileSelect,
}: Props) {
  // The hook loads on a non-null path, so gating on `enabled` by passing null
  // keeps one load/reset implementation for the sidebar and the board tab.
  const planning = usePlanningDocuments(enabled ? folderPath : null);
  const [screen, setScreen] = useState<PlanningScreen>("conversations");

  useEffect(() => {
    // Screen navigation is sidebar-only state: leaving the panel must not
    // reopen it on the board screen next time it is shown.
    if (!enabled || !folderPath) setScreen("conversations");
  }, [enabled, folderPath]);

  const openDocument = (document: PlanningDocument) => {
    planning.openDocument(document);
    setScreen("board");
  };

  const createDocument = () => {
    planning.createDocument();
    setScreen("board");
  };

  const deleteDocument = async () => {
    await planning.deleteDocument();
    setScreen("conversations");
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
          documents={planning.documents}
          onCreate={createDocument}
          onOpen={openDocument}
        />
      )}
      {screen === "board" && (
        <PlanningBoard
          documents={planning.documents}
          folderPath={folderPath}
          selectedId={planning.selectedId}
          title={planning.title}
          content={planning.content}
          kind={planning.kind}
          editing={planning.editing}
          saving={planning.saving}
          onBack={() => setScreen("conversations")}
          onOpenAsTab={() => onFileSelect(AXON_PLANNING_BOARD_TAB_PATH)}
          onCreate={createDocument}
          onSelect={openDocument}
          onTitleChange={planning.setTitle}
          onContentChange={planning.setContent}
          onKindChange={planning.setKind}
          onEditingChange={planning.setEditing}
          onSave={() => void planning.saveDocument()}
          onRequestDelete={() => planning.setDeleteConfirmationOpen(true)}
          onMove={planning.moveDocument}
          saveError={planning.saveError}
        />
      )}
      {planning.deleteConfirmationOpen && planning.selectedId && (
        <PlanningDeleteConfirmModal
          documentTitle={planning.title}
          onCancel={() => planning.setDeleteConfirmationOpen(false)}
          onConfirm={() => void deleteDocument()}
        />
      )}
    </div>
  );
}
