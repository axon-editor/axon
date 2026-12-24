/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Inbox } from "lucide-react";
import PlanningBoard from "../../sidebar/root/components/PlanningBoard";
import PlanningDeleteConfirmModal from "../../sidebar/root/modals/PlanningDeleteConfirmModal";
import { usePlanningDocuments } from "../../state/usePlanningDocuments";

interface Props {
    folderPath: string | null;
}

// Editor-area surface for the board tab. It reuses the sidebar board component
// and the shared document hook so both surfaces save through one code path;
// only the wrapper differs (no back navigation, editor-area colors).
export default function PlanningBoardTab({ folderPath }: Props) {
    const planning = usePlanningDocuments(folderPath);

    if (!folderPath) {
        // Virtual tabs survive workspace restore, so the board can outlive the
        // workspace it belongs to until a folder is opened again. Passing null to
        // the hook right above already stops any pending auto-save timer.
        return (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-[12px] text-[var(--axon-editor-foreground)] opacity-60">
                <Inbox size={22} strokeWidth={1.4} />
                <span>Open a workspace to use the planning board.</span>
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col bg-[var(--axon-editor-background)] text-[var(--axon-editor-foreground)]">
            <PlanningBoard
                documents={planning.documents}
                folderPath={folderPath}
                selectedId={planning.selectedId}
                title={planning.title}
                content={planning.content}
                kind={planning.kind}
                draftOpen={planning.draftOpen}
                saving={planning.saving}
                onCreate={planning.createDocument}
                onSelect={planning.openDocument}
                onTitleChange={planning.setTitle}
                onContentChange={planning.setContent}
                onKindChange={planning.setKind}
                onRequestDelete={() => planning.setDeleteConfirmationOpen(true)}
                onMove={planning.moveDocument}
                saveError={planning.saveError}
            />
            {planning.deleteConfirmationOpen && planning.selectedId && (
                <PlanningDeleteConfirmModal
                    documentTitle={planning.title}
                    onCancel={() => planning.setDeleteConfirmationOpen(false)}
                    onConfirm={() => void planning.deleteDocument()}
                />
            )}
        </div>
    );
}
