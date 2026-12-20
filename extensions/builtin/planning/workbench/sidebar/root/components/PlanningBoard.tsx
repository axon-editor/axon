/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ArrowLeft, Save, Trash2 } from "lucide-react";
import MarkdownPreview from "@axon-builtin-markdown/MarkdownPreview";
import type {
  PlanningDocument,
  PlanningDocumentKind,
} from "@axon-editor/shared/planning/planning";
import PlanningBoardCard from "../board/PlanningBoardCard";
import {
  DOCUMENT_KINDS,
  KIND_LABELS,
  KIND_STYLES,
} from "../shared/planningPresentation";

interface Props {
  documents: PlanningDocument[];
  folderPath: string;
  selectedId: string | null;
  title: string;
  content: string;
  kind: PlanningDocumentKind;
  editing: boolean;
  saving: boolean;
  onBack?: () => void;
  onCreate: () => void;
  onSelect: (document: PlanningDocument) => void;
  onTitleChange: (title: string) => void;
  onContentChange: (content: string) => void;
  onKindChange: (kind: PlanningDocumentKind) => void;
  onEditingChange: (editing: boolean) => void;
  onSave: () => void;
  onRequestDelete: () => void;
  saveError: string | null;
}

export default function PlanningBoard(props: Props) {
  const selectedDocument = props.documents.find(
    (document) => document.id === props.selectedId,
  );
  const detailId = selectedDocument?.id ?? "draft";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--axon-sidebar-border)] px-3">
        {props.onBack && (
          <button
            type="button"
            onClick={props.onBack}
            className="flex items-center gap-1 rounded px-1.5 py-1 text-[10px] opacity-60 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
          >
            <ArrowLeft size={12} /> Conversations
          </button>
        )}
        <span className="text-[10px] uppercase tracking-[0.12em] opacity-40">
          Board
        </span>
        <button
          type="button"
          onClick={props.onCreate}
          className="rounded px-1.5 py-1 text-[10px] opacity-60 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
        >
          New
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-3">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-[15px] font-semibold">Workspace board</h2>
            <p className="mt-1 text-[10px] opacity-45">
              Write ideas as Markdown, then shape them into a plan.
            </p>
          </div>
          <span className="text-[10px] opacity-35">{props.documents.length} cards</span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {props.documents.map((document) => (
            <PlanningBoardCard
              key={document.id}
              document={document}
              selected={document.id === props.selectedId}
              onSelect={props.onSelect}
            />
          ))}
          {!props.documents.length && (
            <div className="border-y border-dashed border-[var(--axon-panel-border)] px-3 py-8 text-center text-[10px] opacity-35">
              Your planning dump is empty. Start writing below.
            </div>
          )}
        </div>

        <section className="mt-4 flex min-h-[260px] flex-col overflow-hidden border-t border-[var(--axon-panel-border)] pt-3">
          <div className="flex shrink-0 items-center gap-2 px-1 py-2">
            <span className={`rounded px-1.5 py-0.5 text-[9px] ${KIND_STYLES[props.kind]}`}>
              {KIND_LABELS[props.kind]}
            </span>
            <input
              value={props.title}
              onChange={(event) => props.onTitleChange(event.target.value)}
              disabled={!props.editing}
              className="min-w-0 flex-1 bg-transparent text-[12px] font-medium outline-none disabled:opacity-80"
            />
            <button
              type="button"
              onClick={() => props.onEditingChange(!props.editing)}
              className="rounded px-2 py-1 text-[10px] opacity-55 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
            >
              {props.editing ? "Preview" : "Edit"}
            </button>
          </div>

          {props.editing && (
            <div className="flex shrink-0 items-center gap-2 px-1 py-1.5">
              <select
                value={props.kind}
                onChange={(event) =>
                  props.onKindChange(event.target.value as PlanningDocumentKind)
                }
                className="rounded border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] px-1.5 py-1 text-[9px] outline-none"
              >
                {DOCUMENT_KINDS.map((documentKind) => (
                  <option key={documentKind} value={documentKind}>
                    {KIND_LABELS[documentKind]}
                  </option>
                ))}
              </select>
              <span className="flex-1" />
              {selectedDocument && (
                <button
                  type="button"
                  onClick={props.onRequestDelete}
                  className="flex items-center gap-1 rounded px-1.5 py-1 text-[9px] opacity-50 hover:bg-[var(--axon-panel-overlay-hover)] hover:text-[var(--axon-syntax-error)] hover:opacity-100"
                >
                  <Trash2 size={11} /> Delete
                </button>
              )}
              <button
                type="button"
                onClick={props.onSave}
                disabled={props.saving || !props.title.trim()}
                className="flex items-center gap-1 rounded bg-[var(--axon-panel-overlay-hover)] px-1.5 py-1 text-[9px] text-[var(--axon-syntax-function)] disabled:opacity-35"
              >
                <Save size={11} /> {props.saving ? "Saving" : "Save"}
              </button>
            </div>
          )}

          {props.saveError && (
            <div className="border-b border-[var(--axon-syntax-error)] px-1 py-1.5 text-[10px] text-[var(--axon-syntax-error)]">
              {props.saveError}
            </div>
          )}

          {props.editing ? (
            <textarea
              value={props.content}
              onChange={(event) => props.onContentChange(event.target.value)}
              placeholder="Write in Markdown..."
              className="min-h-0 flex-1 resize-none bg-transparent p-3 text-[11px] leading-5 outline-none"
            />
          ) : (
            <MarkdownPreview
              content={props.content || "_No details added yet._"}
              filePath={`axon://planning/${detailId}`}
              folderPath={props.folderPath}
              showToolbar={false}
            />
          )}
        </section>
      </div>
    </div>
  );
}
