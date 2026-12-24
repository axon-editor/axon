/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Reusable modal shell used by command, search, picker, and outline surfaces.
// The shell owns the overlay, animation, optional drag, and optional resize,
// while colors come from the active Axon theme variables so every empty, error,
// and search message inside these modals follows the selected theme instead of
// inheriting a hard-coded dark UI. Closes on outside click or Escape key.
import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
    PanelResizeHandle,
    useResizablePanel,
} from "../../hooks/useResizablePanel";
import {
    markAxonPerformance,
    measureAxonPerformance,
} from "../../lib/perf/performanceMarks";
import ModalShellHeader from "./header/ModalShellHeader";
import { useDraggableModal } from "./drag/useDraggableModal";

function getModalPerformanceName(title: string | undefined) {
    return (title ?? "untitled").toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

interface Props {
    title?: string;
    /** Replaces the title bar, for modals whose own header should drag. */
    header?: React.ReactNode | ((requestClose: () => void) => React.ReactNode);
    onClose: () => void;
    children: React.ReactNode;
    width?: string;
    bodyClassName?: string;
    animate?: boolean;
    closeDelayMs?: number;
    overlayClassName?: string;
    panelStyle?: CSSProperties;
    /** Persisted id that enables the corner drag-to-resize handle. */
    resizable?: string;
    /** Lets the title bar or custom header move the panel. */
    draggable?: boolean;
}

export default function CommandModal({
    title,
    header,
    onClose,
    children,
    width = "w-[clamp(35rem,39vw,52rem)]",
    bodyClassName = "min-h-0 overflow-auto",
    animate = true,
    closeDelayMs = 170,
    overlayClassName = "",
    panelStyle,
    resizable,
    draggable = true,
}: Props) {
    const ref = useRef<HTMLDivElement>(null);
    const resize = useResizablePanel(ref, resizable);
    const drag = useDraggableModal(ref, draggable && Boolean(title || header));
    const closeTimerRef = useRef<number | null>(null);
    const closingRef = useRef(false);
    const onCloseRef = useRef(onClose);
    const [closing, setClosing] = useState(false);
    const modalName = title ?? "untitled";
    const modalPerformanceName = getModalPerformanceName(title);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    const requestClose = useCallback(() => {
        if (closingRef.current) return;
        closingRef.current = true;
        markAxonPerformance(
            `axon.modal.${modalPerformanceName}.close.request`,
            {
                modal: modalName,
            },
        );

        if (!animate || closeDelayMs <= 0) {
            onCloseRef.current();
            return;
        }

        setClosing(true);

        // The modal has to stay mounted long enough for the leave animation to
        // play, otherwise React removes the overlay immediately and close feels
        // abrupt even when the enter motion is polished. The timer is deliberately
        // not owned by the document listener effect below: that effect re-runs
        // whenever the title or the close callback identity changes, and a cleanup
        // that cleared this timer would strand a full-window fixed overlay on top
        // of the workbench with nothing left to dismiss it. A separate unmount
        // effect owns the timer so only real teardown can cancel the close.
        closeTimerRef.current = window.setTimeout(() => {
            onCloseRef.current();
        }, closeDelayMs);
    }, [animate, closeDelayMs, modalName, modalPerformanceName]);

    useEffect(() => {
        return () => {
            if (closeTimerRef.current) {
                window.clearTimeout(closeTimerRef.current);
            }
        };
    }, []);

    useEffect(() => {
        markAxonPerformance(`axon.modal.${modalPerformanceName}.open`, {
            modal: modalName,
        });
        measureAxonPerformance(
            `axon.modal.${modalPerformanceName}.fromRendererBoot`,
            "axon.renderer.boot.start",
            `axon.modal.${modalPerformanceName}.open`,
        );

        const handler = (e: MouseEvent) => {
            const target = e.target;
            if (!(target instanceof Node)) return;
            if (ref.current && !ref.current.contains(target)) requestClose();
        };
        const keyHandler = (e: KeyboardEvent) => {
            if (e.key === "Escape") requestClose();
        };
        document.addEventListener("mousedown", handler);
        document.addEventListener("keydown", keyHandler);
        return () => {
            document.removeEventListener("mousedown", handler);
            document.removeEventListener("keydown", keyHandler);
            markAxonPerformance(`axon.modal.${modalPerformanceName}.unmount`, {
                modal: modalName,
            });
        };
    }, [modalName, modalPerformanceName, requestClose]);

    const renderedHeader =
        typeof header === "function" ? header(requestClose) : header;

    return createPortal(
        <div
            className={`axon-modal-overlay fixed inset-0 z-50 flex items-center justify-center px-4 py-6 ${overlayClassName} ${
                closing && animate ? "axon-modal-overlay--leaving" : ""
            }`}
        >
            <div
                ref={ref}
                className={`${animate ? "axon-modal-panel" : ""} ${width} relative flex max-h-[calc(100vh-3rem)] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] text-[var(--axon-editor-foreground)] ring-1 ring-white/[0.03] ${
                    closing && animate ? "axon-modal-panel--leaving" : ""
                }`}
                style={{ ...panelStyle, ...resize.style, ...drag.style }}
            >
                <ModalShellHeader
                    title={title}
                    header={renderedHeader}
                    onClose={requestClose}
                    draggable={draggable}
                    dragHandleProps={drag.handleProps}
                />
                <div className={bodyClassName}>{children}</div>
                {resizable && <PanelResizeHandle {...resize.handleProps} />}
            </div>
        </div>,
        document.body,
    );
}
