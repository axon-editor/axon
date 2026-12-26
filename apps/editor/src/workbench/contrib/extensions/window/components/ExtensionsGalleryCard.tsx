/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    CheckCircle2,
    Download,
    LoaderCircle,
    PackageCheck,
    Play,
    ShieldCheck,
} from "lucide-react";
import type { ExtensionListModel } from "../../lib/listingModels";
import { ExtensionAvatar } from "../../components/list/ExtensionAvatar";
import { ExtensionCardPreview } from "../preview/ExtensionCardPreview";

interface Props {
    item: ExtensionListModel;
    variant?: "card" | "hero";
    installing: boolean;
    busy: boolean;
    onOpen: (extensionId: string) => void;
    onOpenWebview?: (extensionId: string) => void;
    onInstall: (extensionId: string) => void;
    onToggle?: (extensionId: string, enabled: boolean) => void;
}

const BADGE_CLASS =
    "rounded-md bg-[var(--axon-panel-overlay-hover)] px-1.5 py-0.5 text-[10px] text-[var(--axon-editor-foreground)] opacity-60";

export const ExtensionsGalleryCard = ({
    item,
    variant = "card",
    installing,
    busy,
    onOpen,
    onOpenWebview,
    onInstall,
    onToggle,
}: Props) => {
    const isHero = variant === "hero";
    const open = () => onOpen(item.id);

    return (
        <article
            role="button"
            tabIndex={0}
            onClick={open}
            onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                open();
            }}
            className={`group relative flex cursor-pointer flex-col rounded-2xl border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] transition-colors hover:border-[var(--axon-accent)] ${
                isHero ? "gap-4 p-5 md:flex-row md:items-start" : "gap-3 p-4"
            }`}
        >
            <ExtensionCardPreview item={item} variant={variant} />

            <div className="flex min-w-0 flex-1 items-start gap-3">
                <ExtensionAvatar
                    name={item.name}
                    publisher={item.publisher}
                    size={isHero ? "lg" : "sm"}
                />
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span
                            className={`truncate font-semibold text-[var(--axon-editor-foreground)] ${
                                isHero ? "text-[16px]" : "text-[13px]"
                            }`}
                        >
                            {item.name}
                        </span>
                        <span className={BADGE_CLASS}>v{item.version}</span>
                        {item.installed && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#152019] px-1.5 py-0.5 text-[10px] text-[#8fe3a2]">
                                <CheckCircle2 size={10} />
                                installed
                            </span>
                        )}
                        {item.builtin && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--axon-accent-muted)] px-1.5 py-0.5 text-[10px] text-[var(--axon-accent)]">
                                <ShieldCheck size={10} />
                                built-in
                            </span>
                        )}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--axon-editor-foreground)] opacity-45">
                        {item.publisher}
                    </div>
                    <p
                        className={`mt-2 text-[var(--axon-editor-foreground)] opacity-65 ${
                            isHero
                                ? "max-w-[60ch] text-[12px] leading-5"
                                : "line-clamp-2 text-[11px] leading-4"
                        }`}
                    >
                        {item.description || "No description provided."}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className={BADGE_CLASS}>{item.kind}</span>
                        {item.hasWebview && (
                            <span className="rounded-md bg-[var(--axon-accent-muted)] px-1.5 py-0.5 text-[10px] text-[var(--axon-accent)]">
                                webview
                            </span>
                        )}
                        {item.keywords.slice(0, isHero ? 4 : 2).map((tag) => (
                            <span key={tag} className={BADGE_CLASS}>
                                {tag}
                            </span>
                        ))}
                    </div>
                </div>
            </div>

            <div
                className={`flex shrink-0 items-center gap-2 ${
                    isHero ? "md:flex-col md:items-end" : "mt-auto justify-end"
                }`}
            >
                {item.hasWebview && item.installed && (
                    <button
                        type="button"
                        disabled={busy}
                        onClick={(event) => {
                            event.stopPropagation();
                            onOpenWebview?.(item.id);
                        }}
                        className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#8fb5d1] bg-[#152e3d] px-3 text-[11px] font-medium text-[#8fb5d1] transition-colors hover:bg-[#1d3a4d] disabled:cursor-default disabled:opacity-55"
                    >
                        <Play size={12} />
                        Open
                    </button>
                )}
                {item.enabled !== null &&
                    !item.builtin &&
                    item.installed &&
                    onToggle && (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={(event) => {
                                event.stopPropagation();
                                onToggle(item.id, !item.enabled);
                            }}
                            className="flex h-8 cursor-pointer items-center rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-overlay-hover)] px-3 text-[11px] text-[var(--axon-editor-foreground)] transition-colors hover:border-[var(--axon-accent)] disabled:cursor-default disabled:opacity-55"
                        >
                            {item.enabled ? "Disable" : "Enable"}
                        </button>
                    )}
                {!item.builtin && (
                    <button
                        type="button"
                        disabled={item.installed || busy}
                        onClick={(event) => {
                            event.stopPropagation();
                            if (!item.installed) onInstall(item.id);
                        }}
                        className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[11px] font-medium transition-colors disabled:cursor-default disabled:opacity-55 ${
                            item.installed
                                ? "border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] text-[var(--axon-editor-foreground)]"
                                : "border-[var(--axon-accent)] bg-[var(--axon-accent-muted)] text-[var(--axon-accent)] hover:bg-[var(--axon-panel-overlay-hover)]"
                        }`}
                    >
                        {item.installed ? (
                            <PackageCheck size={12} />
                        ) : installing ? (
                            <LoaderCircle size={12} className="animate-spin" />
                        ) : (
                            <Download size={12} />
                        )}
                        {item.installed
                            ? "Installed"
                            : installing
                              ? "Installing..."
                              : "Install"}
                    </button>
                )}
            </div>
        </article>
    );
};
