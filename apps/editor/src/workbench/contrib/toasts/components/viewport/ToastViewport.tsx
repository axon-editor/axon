/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useToastSnapshot } from "../../hooks/useToastSnapshot";
import ToastCard from "../card/ToastCard";

const ToastViewport = () => {
    const toasts = useToastSnapshot();
    if (toasts.length === 0) return null;

    return (
        <div
            role="region"
            aria-label="Notifications"
            aria-live="polite"
            className="pointer-events-none fixed right-3 z-[80] flex w-[min(380px,calc(100vw-1.5rem))] flex-col gap-2"
            style={{
                bottom: "calc(var(--axon-status-rail-height) + 0.75rem)",
            }}
        >
            {toasts.map((toast) => (
                <ToastCard key={toast.id} toast={toast} />
            ))}
        </div>
    );
};

export default ToastViewport;
