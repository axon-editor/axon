/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { AXON_PLANNING_BOARD_TAB_PATH } from "./boardTabPath";

// Single matcher for the board tab path so tab labels, restore filtering, and
// the PaneInstance render branch all change together if the path ever moves.
export function isPlanningBoardTabPath(tabPath: string) {
    return tabPath === AXON_PLANNING_BOARD_TAB_PATH;
}
