/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Tab path for the planning board opened in the editor area. It follows the
// axon://<extension>/<view> scheme and cannot collide with the Markdown
// preview paths (axon://planning/<document id>) because those ids are UUIDs
// or "draft", never "board", and preview paths never enter the tab layout.
export const AXON_PLANNING_BOARD_TAB_PATH = "axon://planning/board";
