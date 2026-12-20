/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import type { PlanningDocument } from "@axon-editor/shared/planning/planning";
import PlanningBoardCard from "./PlanningBoardCard";

// Canvas-space grid pitch. The visible grid scales and pans with the view by
// driving the container's CSS background from the same transform values.
const GRID_SIZE = 24;
const MIN_SCALE = 0.25;
const MAX_SCALE = 2.5;
const ZOOM_STEP = 1.1;
// Screen pixels a pointer must travel before a card press becomes a drag, so
// the click that selects a card is not swallowed by tiny hand jitter.
const DRAG_THRESHOLD_PX = 4;
// Slot layout for documents that have never been dragged. Deterministic so
// the sidebar, the tab, and a reloaded session all agree on the positions.
const CARD_WIDTH = 240;
const CARD_GAP = 16;
const SLOT_ROW_HEIGHT = 150;
const SLOT_INSET = 24;
const SLOT_COLUMNS = 3;

interface Props {
  documents: PlanningDocument[];
  selectedId: string | null;
  onSelect: (document: PlanningDocument) => void;
  onOpen: (document: PlanningDocument) => void;
  onMove: (id: string, x: number, y: number) => void;
}

interface CanvasView {
  x: number;
  y: number;
  scale: number;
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

function clampScale(scale: number) {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

function slotPosition(index: number) {
  return {
    x: SLOT_INSET + (index % SLOT_COLUMNS) * (CARD_WIDTH + CARD_GAP),
    y: SLOT_INSET + Math.floor(index / SLOT_COLUMNS) * SLOT_ROW_HEIGHT,
  };
}

function cardPosition(document: PlanningDocument, index: number) {
  if (document.boardX !== null && document.boardY !== null) {
    return { x: document.boardX, y: document.boardY };
  }
  return slotPosition(index);
}

export default function PlanningCanvas(props: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<{
    startX: number;
    startY: number;
    viewX: number;
    viewY: number;
  } | null>(null);
  const dragRef = useRef<CardDrag | null>(null);
  const suppressClickRef = useRef(false);
  const [view, setView] = useState<CanvasView>({ x: 0, y: 0, scale: 1 });
  const [dragPosition, setDragPosition] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [panning, setPanning] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    // React registers wheel listeners passively, so a raw non-passive
    // listener is required to preventDefault; without that the wheel zoom
    // would also scroll the surrounding sidebar or pane.
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = event.deltaY > 0 ? 1 / ZOOM_STEP : ZOOM_STEP;
      const rect = container.getBoundingClientRect();
      const pointerX = event.clientX - rect.left;
      const pointerY = event.clientY - rect.top;
      setView((current) => {
        const scale = clampScale(current.scale * factor);
        const ratio = scale / current.scale;
        return {
          scale,
          x: pointerX - (pointerX - current.x) * ratio,
          y: pointerY - (pointerY - current.y) * ratio,
        };
      });
    };
    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, []);

  const startPan = (event: PointerEvent<HTMLDivElement>) => {
    // Only the primary button pans; right and middle clicks stay available
    // for context menus and OS gestures.
    if (event.button !== 0) return;
    // Cards stop propagation on their own press, so anything reaching here is
    // empty canvas and becomes a pan.
    panRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      viewX: view.x,
      viewY: view.y,
    };
    setPanning(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const movePan = (event: PointerEvent<HTMLDivElement>) => {
    const pan = panRef.current;
    if (!pan) return;
    setView((current) => ({
      ...current,
      x: pan.viewX + (event.clientX - pan.startX),
      y: pan.viewY + (event.clientY - pan.startY),
    }));
  };

  const endPan = () => {
    panRef.current = null;
    setPanning(false);
  };

  const startCardDrag = (
    event: PointerEvent<HTMLDivElement>,
    document: PlanningDocument,
    position: { x: number; y: number },
  ) => {
    if (event.button !== 0) return;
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
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveCard = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    // The delta divides by scale so the card tracks the pointer exactly at
    // any zoom level instead of lagging behind it.
    const deltaX = (event.clientX - drag.startX) / view.scale;
    const deltaY = (event.clientY - drag.startY) / view.scale;
    if (
      !drag.moved &&
      Math.hypot(deltaX, deltaY) * view.scale < DRAG_THRESHOLD_PX
    ) {
      return;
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
    dragRef.current = null;
    setDragPosition(null);
  };

  const captureCardClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    event.stopPropagation();
    suppressClickRef.current = false;
  };

  return (
    <div
      ref={containerRef}
      className={`relative min-h-0 flex-1 touch-none select-none overflow-hidden ${
        panning ? "cursor-grabbing" : "cursor-grab"
      }`}
      style={{
        backgroundImage:
          "radial-gradient(circle, rgba(128, 140, 160, 0.3) 1px, transparent 1px)",
        backgroundSize: `${GRID_SIZE * view.scale}px ${GRID_SIZE * view.scale}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      onPointerDown={startPan}
      onPointerMove={movePan}
      onPointerUp={endPan}
      onPointerCancel={endPan}
    >
      {!props.documents.length && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-[10px] opacity-35">
          Your planning dump is empty. Start writing below.
        </div>
      )}
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
        }}
      >
        {props.documents.map((document, index) => {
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
    </div>
  );
}
