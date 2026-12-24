/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Launch values travel from the extension terminal host through the renderer
// to the main-process ticket request and finally the PTY host. Keeping one
// shared shape prevents profile command, args, and env from drifting between
// those layers.
export interface TerminalLaunchOptions {
    command?: string;
    args?: string[];
    env?: Record<string, string>;
}
