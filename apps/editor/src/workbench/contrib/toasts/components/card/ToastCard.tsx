/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    useEffect,
    useRef,
    useState,
    type FocusEvent as ReactFocusEvent,
} from "react";
import {
    CircleAlert,
    CircleCheck,
    ExternalLink,
    FileText,
    Info,
    TriangleAlert,
    X,
} from "lucide-react";
import type { ToastLevel } from "@axon/toast-api";
import type { WorkbenchToast } from "../../model/toastModel";
import { dismissToast, showToast } from "../../state/toastStore";
import { runToastAction } from "../../action/runToastAction";

interface ToastCardProps {
    toast: WorkbenchToast;
}

const LEVEL_ICONS = {
    info: Info,
    success: CircleCheck,
    warning: TriangleAlert,
    error: CircleAlert,
} as const;

const LEVEL_ACCENT_COLORS: Record<ToastLevel, string> = {
    info: "var(--axon-info-foreground)",
    success: "var(--axon-git-added)",
    warning: "var(--axon-warning-foreground)",
    error: "var(--axon-danger-foreground)",
};

const ToastCard = ({ toast }: ToastCardProps) => {
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const paused = hovered || focused;
    const remainingRef = useRef(toast.durationMs);
    const startedAtRef = useRef(0);
    const activatingRef = useRef(false);
    const LevelIcon = LEVEL_ICONS[toast.level];

    useEffect(() => {
        remainingRef.current = toast.durationMs;
    }, [toast.id, toast.durationMs, toast.revision]);

    useEffect(() => {
        if (paused) return;
        // Timers pause on hover and focus by banking the remaining duration
        // instead of resetting to full on every pointer leave.
        startedAtRef.current = Date.now();
        const timer = window.setTimeout(() => {
            dismissToast(toast.id);
        }, remainingRef.current);
        return () => {
            window.clearTimeout(timer);
            const elapsed = Date.now() - startedAtRef.current;
            remainingRef.current = Math.max(
                0,
                remainingRef.current - elapsed,
            );
        };
    }, [paused, toast.id, toast.revision, toast.durationMs]);

    const activate = async () => {
        if (activatingRef.current) return;
        if (!toast.action) {
            dismissToast(toast.id);
            return;
        }
        activatingRef.current = true;
        const action = toast.action;
        // Dismiss before awaiting so a slow remote fetch cannot be double
        // triggered and the click always removes the toast immediately.
        dismissToast(toast.id);
        const result = await runToastAction(action);
        if (!result.ok) {
            showToast({
                level: "error",
                title: "Action failed",
                message: result.message,
            });
        }
    };

    const handleBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
        const nextTarget = event.relatedTarget as Node | null;
        if (nextTarget && event.currentTarget.contains(nextTarget)) return;
        setFocused(false);
    };

    const accessibleLabel = `${toast.title ? `${toast.title}. ` : ""}${toast.message}${toast.action ? `. ${toast.action.label}` : ""}`;

    return (
        <div
            role="group"
            aria-label={toast.title ?? "Notification"}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={handleBlur}
            className="axon-toast-enter pointer-events-auto flex items-start gap-1 overflow-hidden rounded-lg border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] text-[var(--axon-editor-foreground)] shadow-[0_18px_60px_rgba(0,0,0,0.42)] ring-1 ring-white/[0.03] transition-colors hover:border-[var(--axon-syntax-function)] focus-within:border-[var(--axon-syntax-function)]"
        >
            <button
                type="button"
                aria-label={accessibleLabel}
                onClick={() => void activate()}
                className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 bg-transparent py-2.5 pr-1 pl-3 text-left text-inherit outline-none"
            >
                <div
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-panel-overlay-hover)]"
                    style={{ color: LEVEL_ACCENT_COLORS[toast.level] }}
                >
                    <LevelIcon size={15} />
                </div>

                <div className="min-w-0 flex-1">
                    {toast.title && (
                        <div className="truncate text-[12px] font-medium">
                            {toast.title}
                        </div>
                    )}
                    <div className="mt-0.5 whitespace-pre-wrap break-words text-[11px] leading-5 opacity-75">
                        {toast.message}
                    </div>
                    {toast.action && (
                        <div
                            className="mt-2 flex items-center gap-1.5 text-[11px] font-medium"
                            style={{ color: "var(--axon-syntax-function)" }}
                        >
                            {toast.action.type === "openMarkdown" ? (
                                <FileText size={12} />
                            ) : (
                                <ExternalLink size={12} />
                            )}
                            <span className="truncate">
                                {toast.action.label}
                            </span>
                        </div>
                    )}
                </div>

                {toast.image && (
                    <img
                        src={toast.image.url}
                        alt={toast.image.alt ?? ""}
                        loading="lazy"
                        draggable={false}
                        className="h-14 w-14 shrink-0 rounded-md border border-[var(--axon-panel-border)] object-cover"
                    />
                )}
            </button>

            <button
                type="button"
                aria-label="Dismiss notification"
                title="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
                className="mt-1.5 mr-1.5 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:opacity-100"
            >
                <X size={12} />
            </button>
        </div>
    );
};

export default ToastCard;
