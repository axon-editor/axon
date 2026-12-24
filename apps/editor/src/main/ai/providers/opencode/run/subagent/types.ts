/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export interface SubagentSessionTracker {
    register: (sessionID: string, parentID: string) => void;
    isDescendant: (sessionID: string) => boolean;
}
