/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useSyncExternalStore } from "react";
import {
    getToastSnapshot,
    subscribeToToasts,
} from "../state/toastStore";

export const useToastSnapshot = () =>
    useSyncExternalStore(
        subscribeToToasts,
        getToastSnapshot,
        getToastSnapshot,
    );
