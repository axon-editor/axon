/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// In-editor PDF surface. The document arrives through the same short-lived
// axon:// asset ticket as images and video, and PDF.js fetches byte ranges from
// that route so page rendering does not hold an entire large PDF in the
// renderer. Pages render lazily as they scroll near the viewport; search scans
// the extracted text once and highlights only mounted text layers.

import {
    useCallback,
    useDeferredValue,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import type { FormEvent, KeyboardEvent } from "react";
import {
    ChevronDown,
    ChevronUp,
    FileWarning,
    Lock,
    Search,
    X,
} from "lucide-react";
import {
    getDocument,
    GlobalWorkerOptions,
    PasswordResponses,
    type PDFDocumentProxy,
} from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { useLocalAssetUrl } from "@axon-editor/renderer/shared/hooks/useLocalAssetUrl";
import { getPdfFileName } from "./lib/pdfFiles";
import {
    countPdfTextMatches,
    findPageForPdfMatch,
    MAX_PDF_SEARCH_MATCHES,
} from "./search/pdfSearch";
import "./search/searchHighlights.css";
import PdfPageCanvas from "./viewer/PdfPageCanvas";
import PdfToolbar from "./viewer/PdfToolbar";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfPreviewProps {
    filePath: string;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;
const INITIAL_PAGE = 1;
const INITIAL_SCALE = 1;
const INITIAL_ROTATION = 0;
const ROTATION_STEP = 90;
const RANGE_CHUNK_SIZE = 64 * 1024;
const PAGE_HORIZONTAL_PADDING = 48;
const PAGE_SCROLL_MARGIN = 16;
const CURRENT_PAGE_PROBE_RATIO = 0.35;
const DEFAULT_PAGE_ASPECT_RATIO = 8.5 / 11;

const formatPdfError = (error: unknown) => {
    if (error instanceof Error && error.message) return error.message;
    return "This PDF could not be opened.";
};

const PdfPreview = ({ filePath }: PdfPreviewProps) => {
    const assetUrl = useLocalAssetUrl(filePath);
    const fileName = getPdfFileName(filePath);
    const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(
        null,
    );
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [currentPage, setCurrentPage] = useState(INITIAL_PAGE);
    const [fitWidth, setFitWidth] = useState(true);
    const [zoom, setZoom] = useState(INITIAL_SCALE);
    const [scale, setScale] = useState(INITIAL_SCALE);
    const [rotation, setRotation] = useState(INITIAL_ROTATION);
    const [pageAspectRatio, setPageAspectRatio] = useState(
        DEFAULT_PAGE_ASPECT_RATIO,
    );
    const [viewportWidth, setViewportWidth] = useState(0);
    const [passwordPrompt, setPasswordPrompt] = useState<number | null>(null);
    const [password, setPassword] = useState("");
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [pageMatchCounts, setPageMatchCounts] = useState<number[]>([]);
    const [activeMatchIndex, setActiveMatchIndex] = useState(0);
    const viewportRef = useRef<HTMLDivElement>(null);
    const passwordUpdateRef = useRef<((password: string) => void) | null>(null);
    const pageElementsRef = useRef(new Map<number, HTMLDivElement>());
    const pageTextCacheRef = useRef(new Map<number, string[]>());
    const scrollRafRef = useRef<number | null>(null);
    const deferredSearchQuery = useDeferredValue(searchQuery);

    useEffect(() => {
        let cancelled = false;
        let loadingTask: ReturnType<typeof getDocument> | null = null;

        setPdfDocument(null);
        setLoading(true);
        setError(null);
        setCurrentPage(INITIAL_PAGE);
        setFitWidth(true);
        setZoom(INITIAL_SCALE);
        setScale(INITIAL_SCALE);
        setRotation(INITIAL_ROTATION);
        setPageAspectRatio(DEFAULT_PAGE_ASPECT_RATIO);
        setPasswordPrompt(null);
        setPassword("");
        setSearchOpen(false);
        setSearchQuery("");
        setPageMatchCounts([]);
        setActiveMatchIndex(0);
        pageElementsRef.current.clear();
        pageTextCacheRef.current.clear();
        passwordUpdateRef.current = null;

        if (assetUrl) {
            loadingTask = getDocument({
                url: assetUrl,
                rangeChunkSize: RANGE_CHUNK_SIZE,
                disableAutoFetch: true,
            });
            loadingTask.onPassword = (
                updatePassword: (nextPassword: string) => void,
                reason: number,
            ) => {
                if (cancelled) return;
                passwordUpdateRef.current = updatePassword;
                setPassword("");
                setPasswordPrompt(reason);
            };
            loadingTask.promise
                .then((nextDocument) => {
                    if (cancelled) return;
                    setPdfDocument(nextDocument);
                    setPasswordPrompt(null);
                    setLoading(false);
                    void nextDocument
                        .getPage(1)
                        .then((firstPage) => {
                            if (cancelled) return;
                            const viewport = firstPage.getViewport({
                                scale: 1,
                            });
                            if (viewport.height > 0) {
                                setPageAspectRatio(
                                    viewport.width / viewport.height,
                                );
                            }
                        })
                        .catch(() => {});
                })
                .catch((loadError: unknown) => {
                    if (cancelled) return;
                    console.error("failed to load PDF preview:", loadError);
                    setLoading(false);
                    setError(formatPdfError(loadError));
                });
        }

        return () => {
            cancelled = true;
            passwordUpdateRef.current = null;
            if (loadingTask) {
                void loadingTask.destroy().catch(() => {});
            }
        };
    }, [assetUrl]);

    useEffect(() => {
        const viewport = viewportRef.current;
        if (!viewport) return;
        const updateWidth = (width: number) => {
            setViewportWidth(Math.max(Math.floor(width), 0));
        };
        updateWidth(viewport.clientWidth);
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver((entries) => {
            const entry = entries[0];
            updateWidth(entry ? entry.contentRect.width : viewport.clientWidth);
        });
        observer.observe(viewport);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        return () => {
            if (scrollRafRef.current !== null) {
                cancelAnimationFrame(scrollRafRef.current);
            }
        };
    }, []);

    const pageCount = pdfDocument?.numPages ?? 0;
    const availableWidth = Math.max(
        viewportWidth - PAGE_HORIZONTAL_PADDING * 2,
        0,
    );

    const normalizedSearchQuery = deferredSearchQuery.trim();
    useEffect(() => {
        if (!pdfDocument || !normalizedSearchQuery) {
            setPageMatchCounts([]);
            setActiveMatchIndex(0);
            return;
        }
        let cancelled = false;
        setPageMatchCounts([]);
        setActiveMatchIndex(0);
        const counts = new Array<number>(pdfDocument.numPages).fill(0);
        const scanPages = async () => {
            let totalMatches = 0;
            for (
                let pageNumber = 1;
                pageNumber <= pdfDocument.numPages &&
                totalMatches < MAX_PDF_SEARCH_MATCHES;
                pageNumber += 1
            ) {
                let pageTexts = pageTextCacheRef.current.get(pageNumber);
                if (!pageTexts) {
                    const pdfPage = await pdfDocument.getPage(pageNumber);
                    const textContent = await pdfPage.getTextContent();
                    pageTexts = [];
                    for (const item of textContent.items) {
                        if ("str" in item && typeof item.str === "string") {
                            pageTexts.push(item.str);
                        }
                    }
                    pageTextCacheRef.current.set(pageNumber, pageTexts);
                }
                if (cancelled) return;
                let pageCountMatches = 0;
                for (const text of pageTexts) {
                    pageCountMatches += countPdfTextMatches(
                        text,
                        normalizedSearchQuery,
                    );
                    if (
                        totalMatches + pageCountMatches >=
                        MAX_PDF_SEARCH_MATCHES
                    ) {
                        break;
                    }
                }
                pageCountMatches = Math.min(
                    pageCountMatches,
                    MAX_PDF_SEARCH_MATCHES - totalMatches,
                );
                counts[pageNumber - 1] = pageCountMatches;
                totalMatches += pageCountMatches;
            }
            if (!cancelled) setPageMatchCounts(counts);
        };
        void scanPages().catch((scanError: unknown) => {
            if (cancelled) return;
            console.error("failed to search PDF:", scanError);
            setPageMatchCounts([]);
        });
        return () => {
            cancelled = true;
        };
    }, [normalizedSearchQuery, pdfDocument]);

    const pageMatchOffsets = useMemo(() => {
        let offset = 0;
        return pageMatchCounts.map((count) => {
            const start = offset;
            offset += count;
            return start;
        });
    }, [pageMatchCounts]);

    const totalMatches = useMemo(
        () => pageMatchCounts.reduce((sum, count) => sum + count, 0),
        [pageMatchCounts],
    );
    const safeActiveMatchIndex =
        totalMatches > 0 ? Math.min(activeMatchIndex, totalMatches - 1) : 0;
    const activeMatchPage = useMemo(
        () => findPageForPdfMatch(pageMatchCounts, safeActiveMatchIndex),
        [pageMatchCounts, safeActiveMatchIndex],
    );

    const registerPageElement = useCallback(
        (pageNumber: number, element: HTMLDivElement | null) => {
            if (element) pageElementsRef.current.set(pageNumber, element);
            else pageElementsRef.current.delete(pageNumber);
        },
        [],
    );

    const scrollToPage = useCallback((page: number) => {
        const container = viewportRef.current;
        const pageElement = pageElementsRef.current.get(page);
        if (container && pageElement) {
            container.scrollTop = Math.max(
                pageElement.offsetTop - PAGE_SCROLL_MARGIN,
                0,
            );
        }
        setCurrentPage(page);
    }, []);

    const handleViewportScroll = useCallback(() => {
        if (scrollRafRef.current !== null) return;
        scrollRafRef.current = requestAnimationFrame(() => {
            scrollRafRef.current = null;
            const container = viewportRef.current;
            if (!container) return;
            const probe =
                container.scrollTop +
                container.clientHeight * CURRENT_PAGE_PROBE_RATIO;
            let nextPage = 1;
            for (let page = 1; page <= pageCount; page += 1) {
                const element = pageElementsRef.current.get(page);
                if (!element) continue;
                if (element.offsetTop <= probe) nextPage = page;
                else break;
            }
            setCurrentPage((page) => (page === nextPage ? page : nextPage));
        });
    }, [pageCount]);

    useEffect(() => {
        if (!searchOpen || !activeMatchPage) return;
        scrollToPage(activeMatchPage);
    }, [activeMatchPage, normalizedSearchQuery, scrollToPage, searchOpen]);

    const handlePreviousPage = useCallback(() => {
        scrollToPage(Math.max(1, currentPage - 1));
    }, [currentPage, scrollToPage]);

    const handleNextPage = useCallback(() => {
        scrollToPage(Math.min(Math.max(pageCount, 1), currentPage + 1));
    }, [currentPage, pageCount, scrollToPage]);

    const handlePageChange = useCallback(
        (page: number) => {
            scrollToPage(Math.min(Math.max(pageCount, 1), Math.max(1, page)));
        },
        [pageCount, scrollToPage],
    );

    const handleScaleChange = useCallback((nextScale: number) => {
        setScale(nextScale);
    }, []);

    const handleZoomIn = useCallback(() => {
        setFitWidth(false);
        setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale + ZOOM_STEP)));
    }, [scale]);

    const handleZoomOut = useCallback(() => {
        setFitWidth(false);
        setZoom(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scale - ZOOM_STEP)));
    }, [scale]);

    const handleFitWidth = useCallback(() => {
        setFitWidth(true);
    }, []);

    const handleRotate = useCallback(() => {
        setRotation((current) => (current + ROTATION_STEP) % 360);
    }, []);

    const closeSearch = useCallback(() => {
        setSearchOpen(false);
        setSearchQuery("");
        setActiveMatchIndex(0);
    }, []);

    const handleToggleSearch = useCallback(() => {
        if (searchOpen) {
            closeSearch();
            return;
        }
        setSearchOpen(true);
    }, [closeSearch, searchOpen]);

    const handleSearchQueryChange = useCallback((value: string) => {
        setSearchQuery(value);
        setActiveMatchIndex(0);
    }, []);

    const handleNextMatch = useCallback(() => {
        setActiveMatchIndex((current) =>
            totalMatches > 0
                ? (Math.min(current, totalMatches - 1) + 1) % totalMatches
                : 0,
        );
    }, [totalMatches]);

    const handlePreviousMatch = useCallback(() => {
        setActiveMatchIndex((current) =>
            totalMatches > 0
                ? (Math.min(current, totalMatches - 1) + totalMatches - 1) %
                  totalMatches
                : 0,
        );
    }, [totalMatches]);

    const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.preventDefault();
            if (event.shiftKey) handlePreviousMatch();
            else handleNextMatch();
            return;
        }
        if (event.key === "Escape") {
            event.preventDefault();
            closeSearch();
        }
    };

    const handleOpenExternal = useCallback(() => {
        void window.axon.openLocalAsset(filePath).catch((openError) => {
            console.error("failed to open PDF in system viewer:", openError);
        });
    }, [filePath]);

    const handlePasswordSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const updatePassword = passwordUpdateRef.current;
        if (!updatePassword || !password) return;
        setPasswordPrompt(null);
        setPassword("");
        setLoading(true);
        updatePassword(password);
    };

    const incorrectPassword =
        passwordPrompt === PasswordResponses.INCORRECT_PASSWORD;

    return (
        <div className="flex h-full min-h-0 w-full flex-col bg-[var(--axon-editor-background)]">
            <PdfToolbar
                fileName={fileName}
                currentPage={currentPage}
                pageCount={pageCount}
                scale={scale}
                fitWidth={fitWidth}
                enabled={Boolean(pdfDocument)}
                searchOpen={searchOpen}
                onPreviousPage={handlePreviousPage}
                onNextPage={handleNextPage}
                onPageChange={handlePageChange}
                onZoomIn={handleZoomIn}
                onZoomOut={handleZoomOut}
                onFitWidth={handleFitWidth}
                onRotate={handleRotate}
                onToggleSearch={handleToggleSearch}
                onOpenExternal={handleOpenExternal}
            />

            {searchOpen && pdfDocument && (
                <div className="flex shrink-0 items-center gap-2 border-b border-[var(--axon-panel-border)] bg-[var(--axon-toolbar-background)] px-3 py-1.5">
                    <Search
                        size={13}
                        className="shrink-0 text-[var(--axon-editor-foreground)] opacity-45"
                    />
                    <input
                        autoFocus
                        value={searchQuery}
                        onChange={(event) =>
                            handleSearchQueryChange(event.target.value)
                        }
                        onKeyDown={handleSearchKeyDown}
                        placeholder="Search in PDF"
                        aria-label="Search in PDF"
                        className="min-w-0 flex-1 bg-transparent text-[12px] text-[var(--axon-editor-foreground)] outline-none placeholder:text-[var(--axon-editor-foreground)] placeholder:opacity-35"
                    />
                    <span className="min-w-[3.5rem] text-right text-[11px] tabular-nums text-[var(--axon-editor-foreground)] opacity-45">
                        {totalMatches > 0
                            ? `${safeActiveMatchIndex + 1}/${totalMatches}`
                            : "0/0"}
                    </span>
                    <button
                        type="button"
                        onClick={handlePreviousMatch}
                        disabled={totalMatches === 0}
                        aria-label="Previous match"
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-55 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
                    >
                        <ChevronUp size={13} />
                    </button>
                    <button
                        type="button"
                        onClick={handleNextMatch}
                        disabled={totalMatches === 0}
                        aria-label="Next match"
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-55 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
                    >
                        <ChevronDown size={13} />
                    </button>
                    <button
                        type="button"
                        onClick={closeSearch}
                        aria-label="Close search"
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-55 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                    >
                        <X size={13} />
                    </button>
                </div>
            )}

            <div
                ref={viewportRef}
                onScroll={handleViewportScroll}
                className="relative min-h-0 flex-1 overflow-auto"
            >
                {passwordPrompt !== null ? (
                    <div className="flex h-full min-h-[260px] items-center justify-center p-8">
                        <form
                            onSubmit={handlePasswordSubmit}
                            className="w-full max-w-[320px] rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] p-5"
                        >
                            <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--axon-editor-foreground)]">
                                <Lock size={14} />
                                Password required
                            </div>
                            <p className="mt-2 text-[12px] leading-5 text-[var(--axon-editor-foreground)] opacity-55">
                                {incorrectPassword
                                    ? "That password did not unlock this PDF. Try again."
                                    : "This PDF is encrypted. Enter its password to preview it."}
                            </p>
                            <input
                                type="password"
                                autoFocus
                                value={password}
                                onChange={(event) =>
                                    setPassword(event.target.value)
                                }
                                aria-label="PDF password"
                                className="mt-4 h-8 w-full rounded border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] px-2 text-[12px] text-[var(--axon-editor-foreground)] outline-none transition-colors focus:border-[var(--axon-syntax-function)]"
                            />
                            <button
                                type="submit"
                                disabled={!password}
                                className="mt-3 flex h-8 w-full cursor-pointer items-center justify-center rounded border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] px-3 text-[12px] text-[var(--axon-syntax-function)] transition-colors hover:border-[var(--axon-syntax-function)] hover:bg-[var(--axon-panel-overlay-hover)] disabled:cursor-not-allowed disabled:opacity-35"
                            >
                                Unlock PDF
                            </button>
                        </form>
                    </div>
                ) : error ? (
                    <div className="flex h-full min-h-[260px] items-center justify-center px-8 py-10">
                        <div className="flex max-w-[460px] flex-col items-center text-center">
                            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)]">
                                <FileWarning
                                    size={24}
                                    className="text-[var(--axon-warning-foreground)]"
                                />
                            </div>
                            <div className="max-w-full truncate text-[13px] font-medium text-[var(--axon-editor-foreground)]">
                                {fileName}
                            </div>
                            <p className="mt-3 text-[12px] leading-5 text-[var(--axon-editor-foreground)] opacity-55">
                                {error}
                            </p>
                        </div>
                    </div>
                ) : loading || !pdfDocument ? (
                    <div className="flex h-full min-h-[260px] items-center justify-center text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                        Loading PDF...
                    </div>
                ) : (
                    <div className="flex min-h-full w-max min-w-full flex-col items-center gap-4 p-6">
                        {Array.from({ length: pageCount }, (_, pageIndex) => {
                            const pageNumber = pageIndex + 1;
                            return (
                                <PdfPageCanvas
                                    key={pageNumber}
                                    document={pdfDocument}
                                    pageNumber={pageNumber}
                                    fitWidth={fitWidth}
                                    zoom={zoom}
                                    rotation={rotation}
                                    availableWidth={availableWidth}
                                    pageAspectRatio={pageAspectRatio}
                                    searchQuery={normalizedSearchQuery}
                                    matchOffset={
                                        pageMatchOffsets[pageIndex] ?? 0
                                    }
                                    pageMatchCount={
                                        pageMatchCounts[pageIndex] ?? 0
                                    }
                                    activeMatchIndex={safeActiveMatchIndex}
                                    active={pageNumber === currentPage}
                                    onScaleChange={handleScaleChange}
                                    registerPageElement={registerPageElement}
                                />
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default PdfPreview;
