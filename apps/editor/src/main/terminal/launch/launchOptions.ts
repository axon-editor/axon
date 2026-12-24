/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { TerminalLaunchOptions } from "../../../shared/terminal/terminalLaunch";

const MAX_COMMAND_LENGTH = 1024;
const MAX_ARGS = 64;
const MAX_ARG_LENGTH = 4096;
const MAX_ENV_ENTRIES = 128;
const MAX_ENV_KEY_LENGTH = 256;
const MAX_ENV_VALUE_LENGTH = 8192;

export type TerminalLaunchValidation =
    | { ok: true; launch: TerminalLaunchOptions }
    | { ok: false; message: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

export const normalizeTerminalLaunchOptions = (
    raw: unknown,
): TerminalLaunchValidation => {
    if (raw === undefined || raw === null) return { ok: true, launch: {} };
    if (!isRecord(raw)) {
        return {
            ok: false,
            message: "Terminal launch options must be an object.",
        };
    }

    const rawCommand = raw.command;
    if (
        rawCommand !== undefined &&
        (typeof rawCommand !== "string" ||
            rawCommand.length > MAX_COMMAND_LENGTH ||
            rawCommand.includes("\0"))
    ) {
        return { ok: false, message: "Terminal launch command is invalid." };
    }
    const command =
        typeof rawCommand === "string" ? rawCommand.trim() : undefined;

    let args: string[] | undefined;
    if (raw.args !== undefined) {
        if (!Array.isArray(raw.args) || raw.args.length > MAX_ARGS) {
            return { ok: false, message: "Terminal launch args are invalid." };
        }
        const normalizedArgs: string[] = [];
        for (const arg of raw.args) {
            if (
                typeof arg !== "string" ||
                arg.length > MAX_ARG_LENGTH ||
                arg.includes("\0")
            ) {
                return {
                    ok: false,
                    message: "Terminal launch args are invalid.",
                };
            }
            normalizedArgs.push(arg);
        }
        args = normalizedArgs;
    }

    let env: Record<string, string> | undefined;
    if (raw.env !== undefined) {
        if (
            !isRecord(raw.env) ||
            Object.keys(raw.env).length > MAX_ENV_ENTRIES
        ) {
            return {
                ok: false,
                message: "Terminal launch environment is invalid.",
            };
        }
        const normalizedEnv: Record<string, string> = {};
        for (const [key, value] of Object.entries(raw.env)) {
            if (
                key.length === 0 ||
                key.length > MAX_ENV_KEY_LENGTH ||
                /[=\0]/.test(key) ||
                typeof value !== "string" ||
                value.length > MAX_ENV_VALUE_LENGTH ||
                value.includes("\0")
            ) {
                return {
                    ok: false,
                    message: "Terminal launch environment is invalid.",
                };
            }
            normalizedEnv[key] = value;
        }
        env = normalizedEnv;
    }

    return { ok: true, launch: { command, args, env } };
};
