/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Spotify PKCE OAuth flow, token storage, and refresh.
// The code verifier is stored via an explicit getter/setter instead of a bare
// module-level variable so it survives across CommonJS module boundaries without
// being silently reset by a duplicate require() call.

import * as crypto from "crypto";
import { app, shell } from "electron";
import * as fs from "fs";
import * as path from "path";
import type { SpotifyTokens } from "../../../shared/extensions/spotify";

const SPOTIFY_SCOPES = [
    "user-read-playback-state",
    "user-modify-playback-state",
    "user-read-currently-playing",
    "playlist-read-private",
    "playlist-read-collaborative",
    "user-library-read",
    "user-read-private",
].join(" ");

const REDIRECT_URI = "axon://spotify-callback";
const TOKEN_FILENAME = "spotify-tokens.json";
const AUTH_URL = "https://accounts.spotify.com/authorize";
const TOKEN_URL = "https://accounts.spotify.com/api/token";
const CODE_CHALLENGE_METHOD = "S256";
const VERIFIER_BYTES = 96;
const TOKEN_FILE_MODE = 0o600;
const MS_PER_SECOND = 1000;

const getTokenPath = (): string =>
    path.join(app.getPath("userData"), TOKEN_FILENAME);

// Store the verifier on the global object so it is shared across all
// CommonJS require() calls to this module. Module-level variables in
// CommonJS can end up isolated when the same file is required via different
// resolved paths (for example dist/main paths required from two callers),
// causing the pending verifier to be undefined in the open-url handler even
// though startAuthFlow set it.
const VERIFIER_KEY = "__axon_spotify_code_verifier__";

const getVerifier = (): string | null =>
    ((global as Record<string, unknown>)[VERIFIER_KEY] as string | null) ??
    null;

const setVerifier = (value: string | null): void => {
    (global as Record<string, unknown>)[VERIFIER_KEY] = value;
};

const generateCodeVerifier = (): string =>
    crypto.randomBytes(VERIFIER_BYTES).toString("base64url");

const generateCodeChallenge = async (verifier: string): Promise<string> => {
    const hash = crypto.createHash("sha256").update(verifier).digest();
    return hash.toString("base64url");
};

const parseStoredTokens = (raw: string): SpotifyTokens | null => {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return null;
    }
    if (typeof parsed !== "object" || parsed === null) return null;
    const candidate = parsed as Partial<SpotifyTokens>;
    if (
        typeof candidate.accessToken !== "string" ||
        typeof candidate.refreshToken !== "string" ||
        typeof candidate.expiresAt !== "number"
    ) {
        return null;
    }
    return {
        accessToken: candidate.accessToken,
        refreshToken: candidate.refreshToken,
        expiresAt: candidate.expiresAt,
    };
};

export const loadTokens = (): SpotifyTokens | null => {
    const tokenPath = getTokenPath();
    try {
        if (!fs.existsSync(tokenPath)) return null;
        const raw = fs.readFileSync(tokenPath, "utf-8");
        return parseStoredTokens(raw);
    } catch {
        return null;
    }
};

export const saveTokens = (tokens: SpotifyTokens): void => {
    const tokenPath = getTokenPath();
    fs.writeFileSync(tokenPath, JSON.stringify(tokens), {
        mode: TOKEN_FILE_MODE,
    });
};

export const clearTokens = (): void => {
    const tokenPath = getTokenPath();
    try {
        if (fs.existsSync(tokenPath)) fs.unlinkSync(tokenPath);
    } catch {
        // A missing or already-removed token file is the desired end state.
    }
};

export const startAuthFlow = async (clientId: string): Promise<void> => {
    const verifier = generateCodeVerifier();
    setVerifier(verifier);

    const challenge = await generateCodeChallenge(verifier);

    const params = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        scope: SPOTIFY_SCOPES,
        redirect_uri: REDIRECT_URI,
        code_challenge_method: CODE_CHALLENGE_METHOD,
        code_challenge: challenge,
    });

    const authUrl = `${AUTH_URL}?${params.toString()}`;
    await shell.openExternal(authUrl);
};

export const exchangeCodeForTokens = async (
    clientId: string,
    code: string,
): Promise<SpotifyTokens | null> => {
    const verifier = getVerifier();

    if (!verifier) {
        // The verifier is missing because no auth flow was started in this
        // process session, or because a previous exchange consumed it.
        console.error(
            "[spotify] no pending code verifier, cannot exchange token.",
        );
        return null;
    }

    // Clear immediately so a replayed callback cannot reuse the same verifier.
    setVerifier(null);

    const body = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
        client_id: clientId,
        code_verifier: verifier,
    });

    const response = await fetch(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
    });

    if (!response.ok) {
        const text = await response.text();
        throw new Error(
            `Spotify token exchange failed: ${response.status} ${text}`,
        );
    }

    const data = (await response.json()) as {
        access_token: string;
        refresh_token: string;
        expires_in: number;
    };

    const tokens: SpotifyTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: Date.now() + data.expires_in * MS_PER_SECOND,
    };

    saveTokens(tokens);
    return tokens;
};

export const refreshAccessToken = async (
    clientId: string,
    refreshToken: string,
): Promise<SpotifyTokens | null> => {
    const body = new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: clientId,
    });

    const response = await fetch(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
    });

    if (!response.ok) return null;

    const data = (await response.json()) as {
        access_token: string;
        refresh_token?: string;
        expires_in: number;
    };

    const tokens: SpotifyTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token ?? refreshToken,
        expiresAt: Date.now() + data.expires_in * MS_PER_SECOND,
    };

    saveTokens(tokens);
    return tokens;
};
