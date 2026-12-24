/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useMemo, useRef, useState } from "react";
import { Braces, Box, CircleDot, FunctionSquare, Search } from "lucide-react";
import { type FileSymbol } from "@axon-editor/renderer/features/sidebar/files/lib/icons/fileSymbols";
import CommandModal from "@axon-editor/renderer/shared/components/modals/CommandModal";

interface Props {
    open: boolean;
    filePath: string | null;
    symbols: FileSymbol[];
    onClose: () => void;
    onSelect: (symbol: FileSymbol) => void;
}

function symbolIcon(kind: FileSymbol["kind"]) {
    if (kind === "function" || kind === "method") return FunctionSquare;
    if (kind === "class" || kind === "struct") return Box;
    if (
        kind === "interface" ||
        kind === "type" ||
        kind === "enum" ||
        kind === "namespace"
    )
        return Braces;
    return CircleDot;
}

function getFileName(path: string | null) {
    if (!path) return "No file";
    return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
}

export default function FileOutlineModal({
    open,
    filePath,
    symbols,
    onClose,
    onSelect,
}: Props) {
    const [query, setQuery] = useState("");
    const [selectedIndex, setSelectedIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!open) return;
        setQuery("");
        setSelectedIndex(0);
        setTimeout(() => inputRef.current?.focus(), 50);
    }, [open]);

    const filteredSymbols = useMemo(() => {
        const normalizedQuery = query.trim().toLowerCase();
        if (!normalizedQuery) return symbols;
        return symbols.filter((symbol) =>
            `${symbol.name} ${symbol.kind} ${symbol.preview}`
                .toLowerCase()
                .includes(normalizedQuery),
        );
    }, [query, symbols]);

    const selectedSymbol = filteredSymbols[selectedIndex];

    const selectSymbol = (symbol: FileSymbol) => {
        onSelect(symbol);
        onClose();
    };

    const handleKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setSelectedIndex((index) =>
                Math.min(index + 1, filteredSymbols.length - 1),
            );
        }
        if (event.key === "ArrowUp") {
            event.preventDefault();
            setSelectedIndex((index) => Math.max(index - 1, 0));
        }
        if (event.key === "Enter" && selectedSymbol) {
            selectSymbol(selectedSymbol);
        }
        if (event.key === "Escape") onClose();
    };

    if (!open) return null;

    return (
        <CommandModal
            title={getFileName(filePath)}
            onClose={onClose}
            width="w-[clamp(45rem,50vw,58rem)]"
        >
            <div className="flex items-center gap-2 border-b border-[var(--axon-panel-border)] px-4 py-3">
                <Search
                    size={14}
                    className="shrink-0 text-[var(--axon-editor-foreground)] opacity-45"
                />
                <input
                    ref={inputRef}
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setSelectedIndex(0);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder="search symbols..."
                    className="flex-1 bg-transparent text-[13px] text-[var(--axon-editor-foreground)] outline-none placeholder:text-[var(--axon-editor-foreground)] placeholder:opacity-35"
                />
            </div>

            <div className="max-h-96 overflow-y-auto py-1">
                {!filePath && (
                    <div className="px-4 py-3 text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                        Open a file to view its outline.
                    </div>
                )}
                {filePath && filteredSymbols.length === 0 && (
                    <div className="px-4 py-3 text-[12px] text-[var(--axon-editor-foreground)] opacity-45">
                        No symbols found in this file.
                    </div>
                )}
                {filteredSymbols.map((symbol, index) => {
                    const Icon = symbolIcon(symbol.kind);
                    return (
                        <button
                            key={symbol.id}
                            onClick={() => selectSymbol(symbol)}
                            className={`grid w-full cursor-pointer grid-cols-[18px_1fr_70px] items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                                index === selectedIndex
                                    ? "bg-[var(--axon-panel-overlay-hover)] text-[var(--axon-editor-foreground)]"
                                    : "text-[var(--axon-editor-foreground)] opacity-65 hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
                            }`}
                        >
                            <Icon
                                size={13}
                                className="text-[var(--axon-syntax-function)]"
                            />
                            <span className="min-w-0">
                                <span className="block truncate text-[12px]">
                                    {symbol.name}
                                </span>
                                <span className="block truncate text-[10px] text-[var(--axon-editor-foreground)] opacity-45">
                                    {symbol.preview}
                                </span>
                            </span>
                            <span className="text-right text-[10px] text-[var(--axon-editor-foreground)] opacity-45">
                                {symbol.line}:{symbol.column}
                            </span>
                        </button>
                    );
                })}
            </div>
        </CommandModal>
    );
}
