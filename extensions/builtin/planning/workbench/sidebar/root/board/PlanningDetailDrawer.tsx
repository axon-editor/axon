/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect } from "react";
import { Save, Trash2, X } from "lucide-react";
import MarkdownPreview from "@axon-builtin-markdown/MarkdownPreview";
import type {
  PlanningDocumentKind,
} from "@axon-editor/shared/planning/planning";
import {
  DOCUMENT_KINDS,
  KIND_LABELS,
  KIND_STYLES,
} from "../shared/planningPresentation";

interface Props {
  folderPath: string;
  detailId: string;
  documentTitle: string;
  content: string;
  kind: PlanningDocumentKind;
  editing: boolean;
  saving: boolean;
  saveError: string | null;
  hasDocument: boolean;
  onTitleChange: (title: string) => void;
  onContentChange: (content: string) => void;
  onKindChange: (kind: PlanningDocumentKind) => void;
  onEditingChange: (editing: boolean) => void;
  onSave: () => void;
  onRequestDelete: () => void;
  onClose: () => void;
}

// Floating editor over the canvas. The editor state lives in the shared
// planning hook, so closing the drawer never loses unsaved keystrokes and
// reopening restores exactly what was being written.
export default function PlanningDetailDrawer(props: Props) {
  const { onClose } = props;

  // Esc closes because the drawer covers the right edge of the canvas while
  // typing, where reaching for the close button breaks the writing flow.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <aside className="absolute inset-y-0 right-0 z-[70] flex w-[340px] max-w-[88%] flex-col border-l border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] text-[var(--axon-editor-foreground)] shadow-2xl">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--axon-sidebar-border)] px-3">
        <span className="text-[10px] uppercase tracking-[0.12em] opacity-40">
          Details
        </span>
        <button
          type="button"
          onClick={props.onClose}
          aria-label="Close details"
          className="rounded p-1.5 opacity-60 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
        >
          <X size={12} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col px-3 pb-3 pt-1">
        <div className="flex shrink-0 items-center gap-2 px-1 py-2">
          <span className={`rounded px-1.5 py-0.5 text-[9px] ${KIND_STYLES[props.kind]}`}>
            {KIND_LABELS[props.kind]}
          </span>
          <input
            value={props.documentTitle}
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
            {props.hasDocument && (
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
              disabled={props.saving || !props.documentTitle.trim()}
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
            filePath={`axon://planning/${props.detailId}`}
            folderPath={props.folderPath}
            showToolbar={false}
          />
        )}
      </div>
    </aside>
  );
}
