/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
    TerminalActionResult,
    TerminalCreateSessionRequest,
    TerminalDataEvent,
    TerminalDisposable,
    TerminalExitEvent,
    TerminalProfile,
    TerminalProfileProvider,
    TerminalSessionInfo,
    TerminalSessionResult,
} from "@axon/terminal-api";
import type {
    TerminalApiHostPayload,
    TerminalApiHostRequest,
    TerminalApiHostResult,
} from "../../../../shared/terminal/terminalApi";
import { normalizeTerminalLaunchOptions } from "../../launch/launchOptions";
import { createRendererRequestHost } from "../../../extensions/host/bridge/rendererRequestHost";

const TERMINAL_REQUEST_TIMEOUT_MS = 5000;

interface SessionOwnership {
    extensionId: string;
    rendererId: number;
}

export interface TerminalHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: TerminalApiHostRequest,
    ) => boolean;
}

export interface TerminalHost {
    registerProfile(
        extensionId: string,
        profileId: string,
        provider: TerminalProfileProvider,
    ): TerminalDisposable;
    createSession(
        extensionId: string,
        rendererId: number | null,
        request: unknown,
    ): Promise<TerminalSessionResult>;
    sendInput(
        extensionId: string,
        sessionId: unknown,
        data: unknown,
    ): Promise<TerminalActionResult>;
    resize(
        extensionId: string,
        sessionId: unknown,
        cols: unknown,
        rows: unknown,
    ): Promise<TerminalActionResult>;
    killSession(
        extensionId: string,
        sessionId: unknown,
    ): Promise<TerminalActionResult>;
    listSessions(
        extensionId: string,
        rendererId: number | null,
    ): Promise<TerminalSessionInfo[]>;
    onData(
        extensionId: string,
        listener: (event: TerminalDataEvent) => void,
    ): TerminalDisposable;
    onExit(
        extensionId: string,
        listener: (event: TerminalExitEvent) => void,
    ): TerminalDisposable;
    handleResult(rendererId: number, payload: unknown): void;
    handleEvent(rendererId: number, payload: unknown): void;
    releaseExtension(extensionId: string): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

const readRequiredString = (
    raw: unknown,
    label: string,
): { ok: true; value: string } | { ok: false; message: string } => {
    if (typeof raw !== "string" || raw.trim() === "") {
        return { ok: false, message: `${label} is required.` };
    }
    return { ok: true, value: raw.trim() };
};

const readOptionalString = (
    raw: unknown,
    label: string,
): { ok: true; value: string | undefined } | { ok: false; message: string } => {
    if (raw === undefined) return { ok: true, value: undefined };
    if (typeof raw !== "string" || raw.trim() === "") {
        return { ok: false, message: `${label} must be a non-empty string.` };
    }
    return { ok: true, value: raw.trim() };
};

const readPositiveInteger = (
    raw: unknown,
    label: string,
): { ok: true; value: number } | { ok: false; message: string } => {
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1) {
        return { ok: false, message: `${label} must be a positive integer.` };
    }
    return { ok: true, value: raw };
};

const normalizeTerminalSessionInfo = (
    raw: unknown,
): TerminalSessionInfo | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.id !== "string" ||
        typeof raw.title !== "string" ||
        typeof raw.cwd !== "string"
    ) {
        return undefined;
    }
    const profileId =
        typeof raw.profileId === "string" ? raw.profileId : undefined;
    return { id: raw.id, title: raw.title, cwd: raw.cwd, profileId };
};

const normalizeTerminalHostResult = (raw: unknown): TerminalApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The terminal host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? ""
              : "Terminal operation failed.";
    const session = normalizeTerminalSessionInfo(raw.session);
    const sessions = Array.isArray(raw.sessions)
        ? raw.sessions
              .map(normalizeTerminalSessionInfo)
              .filter((item): item is TerminalSessionInfo => item !== undefined)
        : undefined;
    return { ok: raw.ok, message, session, sessions };
};

const validateProfile = (
    raw: unknown,
): { ok: true; profile: TerminalProfile } | { ok: false; message: string } => {
    if (!isRecord(raw)) {
        return { ok: false, message: "Terminal profile must be an object." };
    }
    if (typeof raw.command !== "string" || raw.command.trim() === "") {
        return {
            ok: false,
            message: "Terminal profile must include a command.",
        };
    }
    const title = readOptionalString(raw.title, "Terminal profile title");
    if (!title.ok) return title;
    const cwd = readOptionalString(raw.cwd, "Terminal profile cwd");
    if (!cwd.ok) return cwd;
    const launch = normalizeTerminalLaunchOptions({
        command: raw.command,
        args: raw.args,
        env: raw.env,
    });
    if (!launch.ok) return launch;
    return {
        ok: true,
        profile: {
            title: title.value,
            command: launch.launch.command ?? raw.command.trim(),
            args: launch.launch.args,
            cwd: cwd.value,
            env: launch.launch.env,
        },
    };
};

export const createTerminalHost = (
    deps: TerminalHostDependencies,
): TerminalHost => {
    const profiles = new Map<string, Map<string, TerminalProfileProvider>>();
    const sessionOwners = new Map<string, SessionOwnership>();
    const dataListeners = new Map<
        string,
        Set<(event: TerminalDataEvent) => void>
    >();
    const exitListeners = new Map<
        string,
        Set<(event: TerminalExitEvent) => void>
    >();

    const bridge = createRendererRequestHost<
        TerminalApiHostPayload,
        TerminalApiHostResult
    >({
        timeoutMs: TERMINAL_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The terminal host did not respond in time.",
        unavailableMessage: "No renderer window is available for terminals.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeTerminalHostResult,
        send: (rendererId, requestId, payload) => {
            // The payload already carries the operation and owner extension id. The
            // bridge adds only the correlation id the renderer echoes back.
            return deps.sendToRenderer(rendererId, { ...payload, requestId });
        },
    });

    const registerProfile = (
        extensionId: string,
        profileId: string,
        provider: TerminalProfileProvider,
    ): TerminalDisposable => {
        const normalizedProfileId = readRequiredString(
            profileId,
            "Terminal profile id",
        );
        if (!normalizedProfileId.ok) {
            throw new Error(normalizedProfileId.message);
        }
        if (!provider || typeof provider.createProfile !== "function") {
            throw new Error(
                `Terminal profile "${normalizedProfileId.value}" must provide createProfile().`,
            );
        }
        let extensionProfiles = profiles.get(extensionId);
        if (!extensionProfiles) {
            extensionProfiles = new Map();
            profiles.set(extensionId, extensionProfiles);
        }
        extensionProfiles.set(normalizedProfileId.value, provider);
        return {
            dispose: () => {
                const currentProfiles = profiles.get(extensionId);
                if (!currentProfiles) return;
                currentProfiles.delete(normalizedProfileId.value);
                if (currentProfiles.size === 0) profiles.delete(extensionId);
            },
        };
    };

    const resolveCreatePayload = async (
        extensionId: string,
        rawRequest: unknown,
    ): Promise<
        | {
              ok: true;
              payload: Extract<
                  TerminalApiHostPayload,
                  { operation: "createSession" }
              >["payload"];
          }
        | { ok: false; message: string }
    > => {
        const request = (rawRequest ??
            {}) as Partial<TerminalCreateSessionRequest>;
        if (!isRecord(request)) {
            return {
                ok: false,
                message: "A terminal create request must be an object.",
            };
        }
        const profileId = readOptionalString(
            request.profileId,
            "Terminal profile id",
        );
        if (!profileId.ok) return profileId;
        const cwd = readOptionalString(request.cwd, "Terminal cwd");
        if (!cwd.ok) return cwd;

        let profile: TerminalProfile | undefined;
        if (profileId.value) {
            const provider = profiles.get(extensionId)?.get(profileId.value);
            if (!provider) {
                return {
                    ok: false,
                    message: `Terminal profile "${profileId.value}" is not registered.`,
                };
            }
            try {
                const rawProfile = await provider.createProfile();
                const validated = validateProfile(rawProfile);
                if (!validated.ok) return validated;
                profile = validated.profile;
            } catch (error) {
                return {
                    ok: false,
                    message:
                        error instanceof Error
                            ? error.message
                            : "Terminal profile creation failed.",
                };
            }
        }

        const requestEnv = normalizeTerminalLaunchOptions({ env: request.env });
        if (!requestEnv.ok) return requestEnv;
        const mergedLaunch = normalizeTerminalLaunchOptions({
            command: profile?.command,
            args: profile?.args,
            env: {
                ...(profile?.env ?? {}),
                ...(requestEnv.launch.env ?? {}),
            },
        });
        if (!mergedLaunch.ok) return mergedLaunch;

        return {
            ok: true,
            payload: {
                extensionId,
                cwd: cwd.value ?? profile?.cwd,
                profileId: profileId.value,
                title: profile?.title,
                launch: mergedLaunch.launch,
            },
        };
    };

    const createSession = async (
        extensionId: string,
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<TerminalSessionResult> => {
        const resolved = await resolveCreatePayload(extensionId, rawRequest);
        if (!resolved.ok) return resolved;
        const result = await bridge.request(rendererId, {
            operation: "createSession",
            payload: resolved.payload,
        });
        if (result.ok && result.session && rendererId !== null) {
            // Ownership is recorded only after the renderer confirms the tab mounted.
            // Later input, resize, kill, and event delivery all check this mapping.
            sessionOwners.set(result.session.id, { extensionId, rendererId });
        }
        return {
            ok: result.ok,
            message: result.message,
            session: result.session,
        };
    };

    const findOwnedSession = (extensionId: string, rawSessionId: unknown) => {
        const sessionId = readRequiredString(
            rawSessionId,
            "Terminal session id",
        );
        if (!sessionId.ok) return sessionId;
        const owner = sessionOwners.get(sessionId.value);
        if (!owner || owner.extensionId !== extensionId) {
            return {
                ok: false as const,
                message: `No terminal session matches ${sessionId.value}.`,
            };
        }
        return { ok: true as const, sessionId: sessionId.value, owner };
    };

    const sendInput = async (
        extensionId: string,
        rawSessionId: unknown,
        rawData: unknown,
    ): Promise<TerminalActionResult> => {
        const owned = findOwnedSession(extensionId, rawSessionId);
        if (!owned.ok) return owned;
        if (typeof rawData !== "string") {
            return { ok: false, message: "Terminal input must be a string." };
        }
        const result = await bridge.request(owned.owner.rendererId, {
            operation: "sendInput",
            extensionId,
            sessionId: owned.sessionId,
            data: rawData,
        });
        return { ok: result.ok, message: result.message };
    };

    const resize = async (
        extensionId: string,
        rawSessionId: unknown,
        rawCols: unknown,
        rawRows: unknown,
    ): Promise<TerminalActionResult> => {
        const owned = findOwnedSession(extensionId, rawSessionId);
        if (!owned.ok) return owned;
        const cols = readPositiveInteger(rawCols, "Terminal cols");
        if (!cols.ok) return cols;
        const rows = readPositiveInteger(rawRows, "Terminal rows");
        if (!rows.ok) return rows;
        const result = await bridge.request(owned.owner.rendererId, {
            operation: "resize",
            extensionId,
            sessionId: owned.sessionId,
            cols: cols.value,
            rows: rows.value,
        });
        return { ok: result.ok, message: result.message };
    };

    const killSession = async (
        extensionId: string,
        rawSessionId: unknown,
    ): Promise<TerminalActionResult> => {
        const owned = findOwnedSession(extensionId, rawSessionId);
        if (!owned.ok) return owned;
        const result = await bridge.request(owned.owner.rendererId, {
            operation: "killSession",
            extensionId,
            sessionId: owned.sessionId,
        });
        return { ok: result.ok, message: result.message };
    };

    const listSessions = async (
        extensionId: string,
        rendererId: number | null,
    ): Promise<TerminalSessionInfo[]> => {
        const result = await bridge.request(rendererId, {
            operation: "listSessions",
            extensionId,
        });
        if (!result.ok || !result.sessions) return [];
        // The renderer returns managed sessions from its window. Filter again by
        // host ownership so one extension can never inspect another's sessions.
        return result.sessions.filter(
            (session) =>
                sessionOwners.get(session.id)?.extensionId === extensionId,
        );
    };

    const addListener = <Event>(
        listeners: Map<string, Set<(event: Event) => void>>,
        extensionId: string,
        listener: (event: Event) => void,
    ): TerminalDisposable => {
        if (typeof listener !== "function") {
            throw new Error("Terminal event listener must be a function.");
        }
        let extensionListeners = listeners.get(extensionId);
        if (!extensionListeners) {
            extensionListeners = new Set();
            listeners.set(extensionId, extensionListeners);
        }
        extensionListeners.add(listener);
        return {
            dispose: () => {
                const current = listeners.get(extensionId);
                if (!current) return;
                current.delete(listener);
                if (current.size === 0) listeners.delete(extensionId);
            },
        };
    };

    const onData = (
        extensionId: string,
        listener: (event: TerminalDataEvent) => void,
    ) => addListener(dataListeners, extensionId, listener);

    const onExit = (
        extensionId: string,
        listener: (event: TerminalExitEvent) => void,
    ) => addListener(exitListeners, extensionId, listener);

    const handleEvent = (rendererId: number, raw: unknown) => {
        if (!isRecord(raw) || typeof raw.sessionId !== "string") return;
        const owner = sessionOwners.get(raw.sessionId);
        if (!owner || owner.rendererId !== rendererId) return;
        if (raw.event === "data" && typeof raw.data === "string") {
            const event: TerminalDataEvent = {
                sessionId: raw.sessionId,
                data: raw.data,
            };
            for (const listener of dataListeners.get(owner.extensionId) ?? []) {
                listener(event);
            }
            return;
        }
        if (raw.event === "exit") {
            const exitCode =
                typeof raw.exitCode === "number" &&
                Number.isInteger(raw.exitCode)
                    ? raw.exitCode
                    : null;
            const event: TerminalExitEvent = {
                sessionId: raw.sessionId,
                exitCode,
            };
            // Delete ownership before notifying so a listener that immediately opens
            // a replacement session cannot observe stale ownership.
            sessionOwners.delete(raw.sessionId);
            for (const listener of exitListeners.get(owner.extensionId) ?? []) {
                listener(event);
            }
        }
    };

    return {
        registerProfile,
        createSession,
        sendInput,
        resize,
        killSession,
        listSessions,
        onData,
        onExit,
        handleResult: (rendererId, payload) => {
            bridge.handleResult(rendererId, payload);
        },
        handleEvent,
        releaseExtension: (extensionId) => {
            // Deactivation removes profile providers and event listeners. Existing
            // terminal tabs stay alive for the user, but the extension loses control
            // over them and cannot receive further output.
            profiles.delete(extensionId);
            dataListeners.delete(extensionId);
            exitListeners.delete(extensionId);
        },
    };
};

let configuredTerminalHost: TerminalHost | null = null;

export const configureTerminalHost = (host: TerminalHost | null) => {
    configuredTerminalHost = host;
};

export const getTerminalHost = () => configuredTerminalHost;
