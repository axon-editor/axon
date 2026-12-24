/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Shared planning document state for every surface that shows planning cards:
// the sidebar conversation/board screens and the axon://planning/board tab.
// Extracted before the tab existed so both surfaces keep one save/delete
// implementation; screen navigation stays with each caller because the tab has
// no conversation list to return to.
import { useEffect, useRef, useState } from "react";
import type {
    PlanningDocument,
    PlanningDocumentKind,
} from "@axon-editor/shared/planning/planning";

const NEW_DOCUMENT_TITLE = "New planning note";
const NEW_DOCUMENT_BODY =
    "## Context\n\nDescribe the idea, constraint, or next step here.";
const SAVE_ERROR_FALLBACK = "Planning document could not be saved.";
// Long enough that normal typing does not fire an IPC call per keystroke,
// short enough that switching cards or closing the drawer never loses work.
const AUTO_SAVE_DELAY_MS = 600;

interface DraftSnapshot {
    title: string;
    content: string;
    kind: PlanningDocumentKind;
    selectedId: string | null;
}

export function usePlanningDocuments(folderPath: string | null) {
    const [documents, setDocuments] = useState<PlanningDocument[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [title, setTitleState] = useState("");
    const [content, setContentState] = useState("");
    const [kind, setKindState] = useState<PlanningDocumentKind>("note");
    // True between pressing New and the first auto-save creating a row. The
    // drawer uses this to stay open while the draft still has no id.
    const [draftOpen, setDraftOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
    // Dirty tracks whether the drawer fields differ from what was last saved;
    // the debounce effect only runs a timer while there is something to write.
    const [dirty, setDirty] = useState(false);
    // Bumped after an in-flight save finishes so a draft that changed while it
    // was running gets picked up by the debounce effect again.
    const [saveNonce, setSaveNonce] = useState(0);

    // The latest draft lives in a ref because the debounce timer and the async
    // save both read it after React renders may have moved on. Reading state
    // there would capture stale values and save half-typed documents.
    const draftRef = useRef<DraftSnapshot>({
        title: "",
        content: "",
        kind: "note",
        selectedId: null,
    });
    // Only one save request is allowed at a time. A second edit while it runs
    // queues one follow-up save instead of racing two inserts for a new card.
    const savingRef = useRef(false);
    const queuedSaveRef = useRef(false);
    // Revision changes on every field edit; a save only clears dirty when the
    // revision still matches the snapshot it sent, so typing during the request
    // keeps the draft marked dirty for the next pass.
    const revisionRef = useRef(0);
    // Incremented when the active document changes. A slow save from the old
    // document must not overwrite selectedId and yank the drawer to that card.
    const selectionTokenRef = useRef(0);
    // Mirrors dirty synchronously so a planning-changed event can tell whether
    // the draft has unsaved keystrokes before React commits the next render.
    const dirtyRef = useRef(false);

    const markDirty = (next: boolean) => {
        dirtyRef.current = next;
        setDirty(next);
    };

    useEffect(() => {
        // A null path means no workspace or planning disabled: the previous
        // workspace's cards must not linger against the next folder. Responses
        // that arrive after a path switch are ignored via the active flag.
        if (!folderPath) {
            setDocuments([]);
            setSelectedId(null);
            setTitleState("");
            setContentState("");
            setDraftOpen(false);
            markDirty(false);
            setSaveError(null);
            draftRef.current = {
                title: "",
                content: "",
                kind: "note",
                selectedId: null,
            };
            return;
        }
        let active = true;
        void window.axon.listPlanningDocuments(folderPath).then((next) => {
            // The effect cleanup flips active when folderPath changes, so a slow
            // list from the previous workspace cannot repopulate the board.
            if (active) setDocuments(next);
        });
        return () => {
            active = false;
        };
    }, [folderPath]);

    useEffect(() => {
        if (!folderPath) return;
        let active = true;
        // Every surface and agent writes go straight to SQLite and the main
        // process broadcasts this event, so reload both lists and sync the open
        // drawer without depending on a workspace switch or a manual refresh.
        const cleanup = window.axon.onPlanningChanged((event) => {
            if (event.folderPath !== folderPath) return;
            void window.axon.listPlanningDocuments(folderPath).then((next) => {
                if (!active) return;
                setDocuments(next);
                // Never overwrite pending keystrokes or a save already on the wire;
                // the local debounce owns the draft until that write settles.
                if (dirtyRef.current || savingRef.current) return;
                const activeId = draftRef.current.selectedId;
                if (!activeId) return;
                const updated = next.find(
                    (document) => document.id === activeId,
                );
                if (!updated) {
                    // The selected card was deleted externally, for example by the
                    // agent. Clearing the editor closes the drawer instead of editing a
                    // row that no longer exists.
                    selectionTokenRef.current += 1;
                    revisionRef.current += 1;
                    draftRef.current = {
                        title: "",
                        content: "",
                        kind: "note",
                        selectedId: null,
                    };
                    setSelectedId(null);
                    setTitleState("");
                    setContentState("");
                    setDraftOpen(false);
                    markDirty(false);
                    setDeleteConfirmationOpen(false);
                    setSaveError(null);
                    return;
                }
                // Sync the open drawer with external edits when the user is idle,
                // without marking the draft dirty or echoing a save back to SQLite.
                draftRef.current = {
                    title: updated.title,
                    content: updated.content,
                    kind: updated.kind,
                    selectedId: updated.id,
                };
                revisionRef.current += 1;
                setSelectedId(updated.id);
                setTitleState(updated.title);
                setContentState(updated.content);
                setKindState(updated.kind);
                setDraftOpen(false);
            });
        });
        return () => {
            active = false;
            cleanup();
        };
    }, [folderPath]);

    const persistDraft = async () => {
        if (!folderPath || !draftRef.current.title.trim()) return;
        if (savingRef.current) {
            // A save is already on the wire; remember that this draft is newer and
            // schedule one more pass from the finally block below.
            queuedSaveRef.current = true;
            return;
        }
        // Snapshot everything the request needs before awaiting: the user can
        // keep typing (or switch cards) while SQLite is answering.
        const draft = draftRef.current;
        const revision = revisionRef.current;
        const token = selectionTokenRef.current;
        savingRef.current = true;
        setSaving(true);
        setSaveError(null);
        try {
            const saved = await window.axon.savePlanningDocument(folderPath, {
                id: draft.selectedId ?? undefined,
                kind: draft.kind,
                title: draft.title,
                content: draft.content,
            });
            // Put the saved row at the head of the list so the board order matches
            // the old manual-save behavior: most recently touched card first.
            setDocuments((current) => [
                saved,
                ...current.filter((document) => document.id !== saved.id),
            ]);
            if (selectionTokenRef.current === token) {
                // Still the active draft: attach the row id so the next auto-save
                // updates instead of inserting a duplicate card.
                draftRef.current = {
                    ...draftRef.current,
                    selectedId: saved.id,
                };
                setSelectedId(saved.id);
                setDraftOpen(false);
            }
            if (revisionRef.current === revision) {
                // Nothing changed while the write was in flight, so the stored row
                // now matches the editor and the debounce can go idle.
                markDirty(false);
            }
        } catch (error) {
            // Leave dirty true on failure so the next keystroke retries; the error
            // banner explains why the save indicator did not settle.
            setSaveError(
                error instanceof Error ? error.message : SAVE_ERROR_FALLBACK,
            );
        } finally {
            savingRef.current = false;
            setSaving(false);
            if (queuedSaveRef.current) {
                // Wake the debounce effect even if no field changed after the queue
                // flag was set; without the nonce the effect would stay idle.
                queuedSaveRef.current = false;
                setSaveNonce((value) => value + 1);
            }
        }
    };

    const openDocument = (document: PlanningDocument) => {
        // Load the stored copy into the editor and reset dirty: without this the
        // auto-save effect would immediately write the freshly loaded card back.
        // Flush a pending edit first so switching cards inside the debounce
        // window does not drop what was typed on the previous card.
        if (dirty) void persistDraft();
        selectionTokenRef.current += 1;
        revisionRef.current += 1;
        draftRef.current = {
            title: document.title,
            content: document.content,
            kind: document.kind,
            selectedId: document.id,
        };
        setSelectedId(document.id);
        setTitleState(document.title);
        setContentState(document.content);
        setKindState(document.kind);
        setDraftOpen(false);
        markDirty(false);
        setSaveError(null);
    };

    const createDocument = () => {
        // A new card starts unsaved with no id. Marking it dirty lets the same
        // debounce path insert it shortly after creation, so pressing New alone is
        // enough to get a persisted card. Flush edits to the current card first
        // for the same reason openDocument does.
        if (dirty) void persistDraft();
        selectionTokenRef.current += 1;
        revisionRef.current += 1;
        draftRef.current = {
            title: NEW_DOCUMENT_TITLE,
            content: NEW_DOCUMENT_BODY,
            kind: "note",
            selectedId: null,
        };
        setSelectedId(null);
        setTitleState(NEW_DOCUMENT_TITLE);
        setContentState(NEW_DOCUMENT_BODY);
        setKindState("note");
        setDraftOpen(true);
        markDirty(true);
        setSaveError(null);
    };

    const setTitle = (next: string) => {
        // Mirror the value into the ref synchronously so a save triggered before
        // the next render still sends the keystroke that just happened.
        draftRef.current = { ...draftRef.current, title: next };
        revisionRef.current += 1;
        setTitleState(next);
        markDirty(true);
    };

    const setContent = (next: string) => {
        draftRef.current = { ...draftRef.current, content: next };
        revisionRef.current += 1;
        setContentState(next);
        markDirty(true);
    };

    const setKind = (next: PlanningDocumentKind) => {
        draftRef.current = { ...draftRef.current, kind: next };
        revisionRef.current += 1;
        setKindState(next);
        markDirty(true);
    };

    useEffect(() => {
        // Auto-save is a trailing debounce: each edit resets the timer so a fast
        // typist produces one write instead of a queue of intermediate versions.
        if (!dirty || !folderPath || !title.trim()) return;
        const timer = window.setTimeout(() => {
            void persistDraft();
        }, AUTO_SAVE_DELAY_MS);
        return () => window.clearTimeout(timer);
        // persistDraft is intentionally omitted: it reads refs, and including it
        // would reset the timer on every render instead of only on real edits.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dirty, folderPath, title, content, kind, saveNonce]);

    const deleteDocument = async () => {
        if (!folderPath || !selectedId) return;
        await window.axon.deletePlanningDocument(folderPath, selectedId);
        setDocuments((current) =>
            current.filter((document) => document.id !== selectedId),
        );
        // Reset the editor to an empty state so a late auto-save timer cannot
        // resurrect the deleted card with the fields still on screen.
        selectionTokenRef.current += 1;
        revisionRef.current += 1;
        draftRef.current = {
            title: "",
            content: "",
            kind: "note",
            selectedId: null,
        };
        setSelectedId(null);
        setTitleState("");
        setContentState("");
        setDraftOpen(false);
        markDirty(false);
        setSaveError(null);
        setDeleteConfirmationOpen(false);
    };

    // Optimistic so the card lands where the pointer dropped without waiting on
    // IPC. A failed write is not surfaced: the position reconciles on the next
    // list reload, and a toast for a layout tweak would be noise.
    const moveDocument = async (id: string, x: number, y: number) => {
        if (!folderPath) return;
        setDocuments((current) =>
            current.map((document) =>
                document.id === id
                    ? { ...document, boardX: x, boardY: y }
                    : document,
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
        draftOpen,
        saving,
        saveError,
        deleteConfirmationOpen,
        setTitle,
        setContent,
        setKind,
        setDeleteConfirmationOpen,
        openDocument,
        createDocument,
        deleteDocument,
        moveDocument,
    };
}
