/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, type ChangeEvent } from "react";
import { Trash2, X } from "lucide-react";
import type {
  PlanningDocumentKind,
} from "@axon-editor/shared/planning/planning";
import {
  DOCUMENT_KINDS,
  KIND_LABELS,
  KIND_STYLES,
} from "../shared/planningPresentation";

interface Props {
  documentTitle: string;
  content: string;
  kind: PlanningDocumentKind;
  saving: boolean;
  saveError: string | null;
  hasDocument: boolean;
  onTitleChange: (title: string) => void;
  onContentChange: (content: string) => void;
  onKindChange: (kind: PlanningDocumentKind) => void;
  onRequestDelete: () => void;
  onClose: () => void;
}

// Floating editor over the canvas. The editor state lives in the shared
// planning hook, so closing the drawer never loses unsaved keystrokes and
// reopening restores exactly what was being written. There is no edit mode or
// save button: fields are always editable and the hook debounces writes to
// disk while the user types.
export default function PlanningDetailDrawer(props: Props) {
  const { onClose } = props;

  // Esc closes because the drawer covers the right edge of the canvas while
  // typing, where reaching for the close button breaks the writing flow.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Only react to plain Esc so shortcuts like Cmd+Esc for window actions
      // are not swallowed while focus sits inside the drawer.
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleTitleChange = (event: ChangeEvent<HTMLInputElement>) => {
    // Passing the raw value keeps spaces the user types mid-word; trimming
    // is only a save-time guard in the hook because an empty title would
    // otherwise erase the card title while retyping.
    props.onTitleChange(event.target.value);
  };

  const handleKindChange = (event: ChangeEvent<HTMLSelectElement>) => {
    props.onKindChange(event.target.value as PlanningDocumentKind);
  };

  const handleContentChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    props.onContentChange(event.target.value);
  };

  return (
    <aside className="axon-popup-surface absolute inset-y-0 right-0 z-[70] flex w-[340px] max-w-[88%] flex-col border-l border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] text-[var(--axon-editor-foreground)] shadow-2xl">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--axon-sidebar-border)] px-3">
        <span className="flex items-center gap-2 text-[10px] uppercase tracking-[0.12em] opacity-40">
          Details
          {props.saving && (
            <span className="normal-case tracking-normal opacity-80">
              Saving...
            </span>
          )}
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
            onChange={handleTitleChange}
            placeholder="Untitled note"
            className="min-w-0 flex-1 bg-transparent text-[12px] font-medium outline-none"
          />
        </div>

        <div className="flex shrink-0 items-center gap-2 px-1 py-1.5">
          <select
            value={props.kind}
            onChange={handleKindChange}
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
        </div>

        {props.saveError && (
          <div className="border-b border-[var(--axon-syntax-error)] px-1 py-1.5 text-[10px] text-[var(--axon-syntax-error)]">
            {props.saveError}
          </div>
        )}

        <textarea
          value={props.content}
          onChange={handleContentChange}
          placeholder="Write in Markdown..."
          className="min-h-0 flex-1 resize-none bg-transparent p-3 text-[11px] leading-5 outline-none"
        />
      </div>
    </aside>
  );
}
