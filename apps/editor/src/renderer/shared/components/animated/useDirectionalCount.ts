/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useRef, useState } from "react";

const COUNT_ROLL_DURATION_MS = 280;

interface DirectionalCountState {
    from: number;
    to: number;
    direction: "up" | "down" | "idle";
    animationId: number;
}

export function useDirectionalCount(target: number) {
    const displayedValue = useRef(target);
    const animationId = useRef(0);
    const [state, setState] = useState<DirectionalCountState>({
        from: target,
        to: target,
        direction: "idle",
        animationId: 0,
    });

    useEffect(() => {
        const previous = displayedValue.current;
        if (previous === target) return;
        displayedValue.current = target;
        const nextAnimationId = animationId.current + 1;
        animationId.current = nextAnimationId;
        setState({
            from: previous,
            to: target,
            direction: target > previous ? "up" : "down",
            animationId: nextAnimationId,
        });

        const timeout = window.setTimeout(() => {
            setState({
                from: target,
                to: target,
                direction: "idle",
                animationId: nextAnimationId,
            });
        }, COUNT_ROLL_DURATION_MS);
        return () => window.clearTimeout(timeout);
    }, [target]);

    return state;
}
