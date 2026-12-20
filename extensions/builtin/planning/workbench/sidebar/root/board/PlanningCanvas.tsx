/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
  useRef,
  useState,
  type DragEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import type { PlanningDocument } from "@axon-editor/shared/planning/planning";
import PlanningBoardCard from "./PlanningBoardCard";
import CanvasStyleBar from "./tools/components/CanvasStyleBar";
import CanvasToolbar from "./tools/components/CanvasToolbar";
import CanvasZoomControls from "./tools/components/CanvasZoomControls";
import HtmlItemLayer from "./tools/layers/HtmlItemLayer";
import SelectionOverlay from "./tools/layers/SelectionOverlay";
import VectorItemLayer from "./tools/layers/VectorItemLayer";
import { DRAG_THRESHOLD_PX } from "./tools/model/canvasTools";
import { useCanvasTools } from "./tools/state/useCanvasTools";
import { useCanvasView } from "./tools/view/useCanvasView";

// Canvas-space grid pitch. The visible grid scales and pans with the view by
// driving the container's CSS background from the same transform values.
const GRID_SIZE = 24;
// Slot layout for documents that have never been dragged. Deterministic so
// the sidebar, the tab, and a reloaded session all agree on the positions.
const CARD_WIDTH = 240;
const CARD_GAP = 16;
const SLOT_ROW_HEIGHT = 150;
const SLOT_INSET = 24;
const SLOT_COLUMNS = 3;
// Faint enough that ink and shapes stay the focus; the same color works on
// both light and dark editor backgrounds.
const GRID_COLOR = "rgba(128, 140, 160, 0.3)";

interface Props {
  folderPath: string;
  documents: PlanningDocument[];
  selectedId: string | null;
  onSelect: (document: PlanningDocument) => void;
  onOpen: (document: PlanningDocument) => void;
  onMove: (id: string, x: number, y: number) => void;
}

interface CardDrag {
  id: string;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
}

function slotPosition(index: number) {
  // Row-major fill keeps visual reading order when several unplaced cards
  // exist at once; integer math avoids drift between sessions.
  return {
    x: SLOT_INSET + (index % SLOT_COLUMNS) * (CARD_WIDTH + CARD_GAP),
    y: SLOT_INSET + Math.floor(index / SLOT_COLUMNS) * SLOT_ROW_HEIGHT,
  };
}

// Unplaced documents fill the deterministic slot grid; once a card has been
// dragged its persisted board coordinates win over the slot forever after.
function cardPosition(document: PlanningDocument, index: number) {
  if (document.boardX !== null && document.boardY !== null) {
    return { x: document.boardX, y: document.boardY };
  }
  return slotPosition(index);
}

export default function PlanningCanvas(props: Props) {
  // Container ref drives screen-to-canvas math for every gesture and hosts
  // the non-passive wheel zoom listener registered by the view hook.
  const containerRef = useRef<HTMLDivElement>(null);
  // Card drag state lives in a ref because pointer move updates it many
  // times per second; only the last position is mirrored into state to paint.
  const dragRef = useRef<CardDrag | null>(null);
  // A completed card drag ends with a click event; this flag swallows that
  // single click so moving a card does not also select or open it.
  const suppressClickRef = useRef(false);
  const [dragPosition, setDragPosition] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  // The view hook owns pan/zoom math plus the non-passive wheel listener;
  // tools receive its screenToCanvas so every gesture shares one transform.
  const canvasView = useCanvasView(containerRef);
  const tools = useCanvasTools({
    folderPath: props.folderPath,
    view: canvasView.view,
    setView: canvasView.setView,
    containerRef,
    screenToCanvas: canvasView.screenToCanvas,
  });

  // Panning keeps the grab cursor while drawing tools switch to a crosshair;
  // the text tool signals inline editing through the native text cursor.
  // The eraser shares the crosshair so it reads as an active drawing mode.
  const cursorClass = tools.panning
    ? "cursor-grabbing"
    : tools.tool === "select"
      ? "cursor-grab"
      : tools.tool === "text"
        ? "cursor-text"
        : "cursor-crosshair";

  const startCardDrag = (
    event: PointerEvent<HTMLDivElement>,
    document: PlanningDocument,
    position: { x: number; y: number },
  ) => {
    // Under drawing tools the card stays out of the way: the press bubbles up
    // so ink and shapes start over cards instead of dragging a card by
    // accident. Only the select tool grabs cards.
    if (tools.tool !== "select" || event.button !== 0) return;
    event.stopPropagation();
    dragRef.current = {
      id: document.id,
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y,
      lastX: position.x,
      lastY: position.y,
      moved: false,
    };
    // Capture is deferred to moveCard: capturing on pointerdown retargets
    // the click and double-click events to this wrapper, and the card
    // button would never see them.
  };

  const moveCard = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    // The delta divides by scale so the card tracks the pointer exactly at
    // any zoom level instead of lagging behind it.
    const deltaX = (event.clientX - drag.startX) / canvasView.view.scale;
    const deltaY = (event.clientY - drag.startY) / canvasView.view.scale;
    if (
      Math.hypot(deltaX, deltaY) * canvasView.view.scale < DRAG_THRESHOLD_PX
    ) {
      // Below the threshold the press is still a click on the card button;
      // leave capture unclaimed so the click reaches it.
      return;
    }
    if (!drag.moved) {
      // Capturing only once a drag has really started keeps clicks and
      // double-clicks aimed at the card button while still tracking the
      // pointer after it leaves the board.
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    drag.moved = true;
    drag.lastX = drag.originX + deltaX;
    drag.lastY = drag.originY + deltaY;
    setDragPosition({
      id: drag.id,
      x: drag.lastX,
      y: drag.lastY,
    });
  };

  const endCardDrag = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (drag.moved) {
      // A drag ends with a click event on the same element; flagging it keeps
      // that click from reselecting the card the user just moved. The final
      // position comes from the ref, not state, because the pointer-up can
      // land before the last move's state update is committed.
      suppressClickRef.current = true;
      props.onMove(drag.id, drag.lastX, drag.lastY);
    }
    setDragPosition(null);
  };

  const cancelCardDrag = () => {
    // Interrupted drags (pointercancel) reset the visual position without
    // persisting the half-finished move.
    dragRef.current = null;
    setDragPosition(null);
  };

  const captureCardClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    // Capture phase stops the click before the card button's own onClick
    // can select or open the card that was just dragged.
    event.stopPropagation();
    suppressClickRef.current = false;
  };

  // Dropping image files onto the board behaves like inserting them from the
  // toolbar, except the first image is centered on the drop point instead of
  // the viewport center. Checking the types list keeps text drags inside
  // input fields from being swallowed by the canvas.
  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (event.dataTransfer.types.includes("Files")) event.preventDefault();
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    const files = Array.from(event.dataTransfer.files).filter((file) =>
      file.type.startsWith("image/"),
    );
    if (!files.length) {
      // Non-image drops (text snippets, links) keep their browser default.
      return;
    }
    // Prevent default only for real image drops so dropping a file onto the
    // window does not navigate the renderer away from the app.
    event.preventDefault();
    const point = canvasView.screenToCanvas(event.clientX, event.clientY);
    void tools.addImages(files, point);
  };

  const handleToolbarImages = (files: File[]) => {
    // No anchor means the batch centers itself in the current viewport.
    void tools.addImages(files);
  };

  return (
    <div
      ref={containerRef}
      className={`relative min-h-0 flex-1 touch-none select-none overflow-hidden ${cursorClass}`}
      style={{
        // Grid stays in screen space and only its size and offset follow the
        // view transform, which is cheaper than scaling a giant background.
        backgroundImage: `radial-gradient(circle, ${GRID_COLOR} 1px, transparent 1px)`,
        backgroundSize: `${GRID_SIZE * canvasView.view.scale}px ${GRID_SIZE * canvasView.view.scale}px`,
        backgroundPosition: `${canvasView.view.x}px ${canvasView.view.y}px`,
      }}
      onPointerDown={tools.backgroundDown}
      onPointerMove={tools.backgroundMove}
      onPointerUp={tools.backgroundUp}
      onPointerCancel={tools.backgroundCancel}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {!props.documents.length && !tools.items.length && !tools.editor && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-[10px] opacity-35">
          Draw, write notes, or drop images onto the board.
        </div>
      )}
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{
          transform: `translate(${canvasView.view.x}px, ${canvasView.view.y}px) scale(${canvasView.view.scale})`,
        }}
      >
        {props.documents.map((document, index) => {
          // The card being dragged uses live pointer position; all others use
          // their persisted coordinates or their deterministic slot.
          const position =
            dragPosition?.id === document.id
              ? { x: dragPosition.x, y: dragPosition.y }
              : cardPosition(document, index);
          return (
            <div
              key={document.id}
              className="absolute"
              style={{
                left: position.x,
                top: position.y,
                width: CARD_WIDTH,
              }}
              onPointerDown={(event) => startCardDrag(event, document, position)}
              onPointerMove={moveCard}
              onPointerUp={endCardDrag}
              onPointerCancel={cancelCardDrag}
              onClickCapture={captureCardClick}
            >
              <PlanningBoardCard
                document={document}
                selected={document.id === props.selectedId}
                onSelect={props.onSelect}
                onOpen={props.onOpen}
              />
            </div>
          );
        })}
      </div>
      <VectorItemLayer
        items={tools.items}
        liveStroke={tools.liveStroke}
        previewShape={tools.previewShape}
        style={tools.style}
        view={canvasView.view}
        tool={tools.tool}
        onItemDown={tools.itemDown}
        onItemMove={tools.itemMove}
        onItemUp={tools.itemUp}
      />
      <HtmlItemLayer
        items={tools.items}
        editor={tools.editor}
        view={canvasView.view}
        tool={tools.tool}
        onItemDown={tools.itemDown}
        onItemMove={tools.itemMove}
        onItemUp={tools.itemUp}
        onItemDoubleClick={tools.onItemDoubleClick}
        onEditorTextChange={tools.onEditorTextChange}
        onEditorCommit={tools.onEditorCommit}
        onEditorCancel={tools.onEditorCancel}
      />
      <SelectionOverlay
        item={tools.selectedItem}
        tool={tools.tool}
        view={canvasView.view}
        editing={Boolean(tools.editor)}
        onHandleDown={tools.handleDown}
        onHandleMove={tools.handleMove}
        onHandleUp={tools.handleUp}
      />
      <CanvasToolbar
        tool={tools.tool}
        onChange={tools.setTool}
        onAddImages={handleToolbarImages}
      />
      <CanvasStyleBar {...tools.styleBar} />
      <CanvasZoomControls
        scale={canvasView.view.scale}
        onZoomIn={canvasView.zoomIn}
        onZoomOut={canvasView.zoomOut}
        onReset={canvasView.resetView}
      />
    </div>
  );
}
