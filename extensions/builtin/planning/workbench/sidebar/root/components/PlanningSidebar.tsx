/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import type {
  PlanningDocument,
  PlanningDocumentKind,
} from "@axon-editor/shared/planning/planning";

interface Props {
  folderPath: string | null;
  enabled: boolean;
}

const documentKinds: PlanningDocumentKind[] = [
  "architecture",
  "decision",
  "task",
  "note",
];

export default function PlanningSidebar({ folderPath, enabled }: Props) {
  const [documents, setDocuments] = useState<PlanningDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [kind, setKind] = useState<PlanningDocumentKind>("note");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!enabled || !folderPath) {
      setDocuments([]);
      setSelectedId(null);
      return;
    }
    let active = true;
    void window.axon.listPlanningDocuments(folderPath).then((next) => {
      if (!active) return;
      setDocuments(next);
      const first = next[0];
      if (first) selectDocument(first);
    });
    return () => {
      active = false;
    };
  }, [enabled, folderPath]);

  const selectDocument = (document: PlanningDocument) => {
    setSelectedId(document.id);
    setTitle(document.title);
    setContent(document.content);
    setKind(document.kind);
  };

  const createDocument = () => {
    setSelectedId(null);
    setTitle("New planning note");
    setContent("");
    setKind("note");
  };

  const saveDocument = async () => {
    if (!folderPath || !title.trim()) return;
    setSaving(true);
    try {
      const saved = await window.axon.savePlanningDocument(folderPath, {
        id: selectedId ?? undefined,
        kind,
        title,
        content,
      });
      setDocuments((current) => {
        const withoutSaved = current.filter((item) => item.id !== saved.id);
        return [saved, ...withoutSaved];
      });
      selectDocument(saved);
    } finally {
      setSaving(false);
    }
  };

  const deleteDocument = async () => {
    if (!folderPath || !selectedId) return;
    await window.axon.deletePlanningDocument(folderPath, selectedId);
    setDocuments((current) => current.filter((item) => item.id !== selectedId));
    createDocument();
  };

  if (!enabled) return null;
  if (!folderPath) {
    return <div className="p-4 text-[11px] opacity-55">Open a workspace to start planning.</div>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col text-[11px] text-[var(--axon-editor-foreground)]">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--axon-sidebar-border)] px-3">
        <span className="font-medium opacity-75">Private workspace plan</span>
        <button type="button" onClick={createDocument} aria-label="New planning note" className="rounded p-1 opacity-55 hover:bg-[var(--axon-sidebar-hover-background)] hover:opacity-100">
          <Plus size={13} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="w-[132px] shrink-0 overflow-auto border-r border-[var(--axon-sidebar-border)] p-1">
          {documents.map((document) => (
            <button
              key={document.id}
              type="button"
              onClick={() => selectDocument(document)}
              className={`mb-0.5 w-full truncate rounded px-2 py-1.5 text-left ${selectedId === document.id ? "bg-[var(--axon-sidebar-hover-background)]" : "opacity-65 hover:bg-[var(--axon-sidebar-hover-background)]"}`}
            >
              {document.title}
            </button>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Title" className="border-b border-[var(--axon-panel-border)] bg-transparent py-1 text-[12px] outline-none" />
          <select value={kind} onChange={(event) => setKind(event.target.value as PlanningDocumentKind)} className="w-fit rounded border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] px-2 py-1 text-[10px] outline-none">
            {documentKinds.map((documentKind) => <option key={documentKind} value={documentKind}>{documentKind}</option>)}
          </select>
          <textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder="Plan the architecture, record decisions, or capture tasks..." className="min-h-0 flex-1 resize-none bg-transparent leading-5 outline-none" />
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => void deleteDocument()} disabled={!selectedId} className="flex items-center gap-1 rounded px-2 py-1 text-[10px] opacity-55 hover:bg-[var(--axon-sidebar-hover-background)] hover:opacity-100 disabled:opacity-25"><Trash2 size={11} />Delete</button>
            <button type="button" onClick={() => void saveDocument()} disabled={saving || !title.trim()} className="flex items-center gap-1 rounded bg-[var(--axon-panel-overlay-hover)] px-2 py-1 text-[10px] hover:text-[var(--axon-syntax-function)] disabled:opacity-35"><Save size={11} />{saving ? "Saving" : "Save"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
