/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { TextLayer } from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist";
import {
    clearPdfSearchHighlights,
    getPdfMatchRanges,
    MAX_PDF_SEARCH_MATCHES,
    setPdfSearchHighlights,
} from "../search/pdfSearch";
import "./pdfViewer.css";

interface PdfPageCanvasProps {
    document: PDFDocumentProxy;
    pageNumber: number;
    fitWidth: boolean;
    zoom: number;
    rotation: number;
    availableWidth: number;
    pageAspectRatio: number;
    searchQuery: string;
    matchOffset: number;
    pageMatchCount: number;
    activeMatchIndex: number;
    active: boolean;
    onScaleChange: (scale: number) => void;
    registerPageElement: (
        pageNumber: number,
        element: HTMLDivElement | null,
    ) => void;
}

const FALLBACK_PAGE_WIDTH = 612;
const MIN_EFFECTIVE_SCALE = 0.1;
const VISIBILITY_ROOT_MARGIN = "800px 0px";

const getRenderScale = (
    fitWidth: boolean,
    zoom: number,
    availableWidth: number,
    baseWidth: number,
) => {
    if (fitWidth && availableWidth > 0 && baseWidth > 0) {
        return Math.max(availableWidth / baseWidth, MIN_EFFECTIVE_SCALE);
    }
    return Math.max(zoom, MIN_EFFECTIVE_SCALE);
};

const PdfPageCanvas = ({
    document,
    pageNumber,
    fitWidth,
    zoom,
    rotation,
    availableWidth,
    pageAspectRatio,
    searchQuery,
    matchOffset,
    pageMatchCount,
    activeMatchIndex,
    active,
    onScaleChange,
    registerPageElement,
}: PdfPageCanvasProps) => {
    const [page, setPage] = useState<PDFPageProxy | null>(null);
    const [renderError, setRenderError] = useState<string | null>(null);
    const [inView, setInView] = useState(false);
    const [textLayerVersion, setTextLayerVersion] = useState(0);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const textLayerRef = useRef<HTMLDivElement>(null);
    const searchOwnerRef = useRef(Symbol("pdf-page-search"));

    const setWrapperRef = useCallback(
        (element: HTMLDivElement | null) => {
            wrapperRef.current = element;
            registerPageElement(pageNumber, element);
        },
        [pageNumber, registerPageElement],
    );

    useEffect(() => {
        const element = wrapperRef.current;
        if (!element) return;
        if (typeof IntersectionObserver === "undefined") {
            setInView(true);
            return;
        }
        const observer = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                if (entry) setInView(entry.isIntersecting);
            },
            { rootMargin: VISIBILITY_ROOT_MARGIN },
        );
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        let cancelled = false;
        setPage(null);
        setRenderError(null);
        setTextLayerVersion(0);
        if (!inView) return;
        document
            .getPage(pageNumber)
            .then((nextPage) => {
                if (cancelled) return;
                setPage(nextPage);
            })
            .catch((error) => {
                if (cancelled) return;
                console.error("failed to load PDF page:", error);
                setRenderError("This page could not be loaded.");
            });
        return () => {
            cancelled = true;
        };
    }, [document, inView, pageNumber]);

    const baseViewport = useMemo(
        () => page?.getViewport({ scale: 1, rotation }) ?? null,
        [page, rotation],
    );

    const effectiveScale = useMemo(
        () =>
            getRenderScale(
                fitWidth,
                zoom,
                availableWidth,
                baseViewport?.width ?? FALLBACK_PAGE_WIDTH,
            ),
        [availableWidth, baseViewport, fitWidth, zoom],
    );

    const displayViewport = useMemo(
        () => page?.getViewport({ scale: effectiveScale, rotation }) ?? null,
        [effectiveScale, page, rotation],
    );

    useEffect(() => {
        if (active && page) onScaleChange(effectiveScale);
    }, [active, effectiveScale, onScaleChange, page]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!page || !canvas || !displayViewport) return;

        const outputScale = window.devicePixelRatio || 1;
        canvas.width = Math.max(
            1,
            Math.floor(displayViewport.width * outputScale),
        );
        canvas.height = Math.max(
            1,
            Math.floor(displayViewport.height * outputScale),
        );

        let renderTask: RenderTask | null = null;
        try {
            renderTask = page.render({
                canvas,
                viewport: displayViewport,
                transform:
                    outputScale !== 1
                        ? [outputScale, 0, 0, outputScale, 0, 0]
                        : undefined,
            });
        } catch (error) {
            console.error("failed to render PDF page:", error);
            setRenderError("This page could not be rendered.");
            return;
        }

        renderTask.promise.catch((error: unknown) => {
            if (
                error instanceof Error &&
                error.name === "RenderingCancelledException"
            ) {
                return;
            }
            console.error("failed to render PDF page:", error);
            setRenderError("This page could not be rendered.");
        });

        return () => {
            renderTask?.cancel();
        };
    }, [displayViewport, page]);

    useEffect(() => {
        const container = textLayerRef.current;
        const owner = searchOwnerRef.current;
        if (!container || !page || !inView || !displayViewport) {
            clearPdfSearchHighlights(owner);
            return;
        }
        let cancelled = false;
        container.replaceChildren();
        const textLayer = new TextLayer({
            textContentSource: page.streamTextContent(),
            container,
            viewport: displayViewport,
        });
        textLayer
            .render()
            .then(() => {
                if (cancelled) return;
                setTextLayerVersion((version) => version + 1);
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                console.error("failed to render PDF text layer:", error);
            });
        return () => {
            cancelled = true;
            textLayer.cancel();
            clearPdfSearchHighlights(owner);
            container.replaceChildren();
        };
    }, [displayViewport, inView, page]);

    const normalizedSearchQuery = searchQuery.trim();
    useEffect(() => {
        const container = textLayerRef.current;
        const owner = searchOwnerRef.current;
        if (!container || !inView || textLayerVersion === 0) {
            clearPdfSearchHighlights(owner);
            return;
        }
        if (!normalizedSearchQuery) {
            clearPdfSearchHighlights(owner);
            return;
        }
        const maxMatches = Math.max(MAX_PDF_SEARCH_MATCHES - matchOffset, 0);
        const ranges = getPdfMatchRanges(
            container,
            normalizedSearchQuery,
            maxMatches,
        );
        const activeLocalIndex = activeMatchIndex - matchOffset;
        const activeRange =
            activeLocalIndex >= 0 &&
            activeLocalIndex < pageMatchCount &&
            activeLocalIndex < ranges.length
                ? ranges[activeLocalIndex]
                : null;
        setPdfSearchHighlights(owner, ranges, activeRange);
        return () => {
            clearPdfSearchHighlights(owner);
        };
    }, [
        activeMatchIndex,
        inView,
        matchOffset,
        normalizedSearchQuery,
        pageMatchCount,
        textLayerVersion,
    ]);

    const placeholderWidth =
        fitWidth && availableWidth > 0
            ? availableWidth
            : FALLBACK_PAGE_WIDTH * zoom;
    const estimatedAspectRatio =
        rotation % 180 === 0 ? pageAspectRatio : 1 / pageAspectRatio;
    const placeholderHeight = Math.max(
        placeholderWidth / Math.max(estimatedAspectRatio, 0.1),
        120,
    );

    const pageSurfaceStyle = useMemo(() => {
        if (!displayViewport) return undefined;
        return {
            width: `${Math.floor(displayViewport.width)}px`,
            height: `${Math.floor(displayViewport.height)}px`,
            "--total-scale-factor": effectiveScale,
            "--scale-round-x": "1px",
            "--scale-round-y": "1px",
        } as CSSProperties;
    }, [displayViewport, effectiveScale]);

    return (
        <div ref={setWrapperRef} data-pdf-page={pageNumber} className="w-full">
            {renderError ? (
                <div
                    className="mx-auto flex items-center justify-center rounded border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] px-6 text-center text-[12px] text-[var(--axon-editor-foreground)] opacity-60"
                    style={{
                        width: placeholderWidth,
                        height: placeholderHeight,
                    }}
                >
                    {renderError}
                </div>
            ) : !inView || !page || !pageSurfaceStyle ? (
                <div
                    className="mx-auto flex items-center justify-center rounded-sm border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] text-[11px] text-[var(--axon-editor-foreground)] opacity-30"
                    style={{
                        width: placeholderWidth,
                        height: placeholderHeight,
                    }}
                >
                    {inView ? "Loading page..." : `Page ${pageNumber}`}
                </div>
            ) : (
                <div
                    className="relative mx-auto overflow-hidden rounded-sm border border-[var(--axon-panel-border)] bg-white shadow-[0_16px_40px_rgba(0,0,0,0.28)]"
                    style={pageSurfaceStyle}
                >
                    <canvas
                        ref={canvasRef}
                        className="block h-full w-full bg-white"
                    />
                    <div ref={textLayerRef} className="textLayer" />
                </div>
            )}
        </div>
    );
};

export default PdfPageCanvas;
