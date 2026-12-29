/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Thin fetch wrapper around the Spotify Web API.
// Every call goes through spotifyFetch which handles token expiry silently:
// if the stored token is within the refresh window of expiry it refreshes
// before the call, and if the API returns 401 it refreshes once and retries.
// This keeps all handlers free of token lifecycle code.

import { loadTokens, refreshAccessToken, saveTokens } from "../auth/spotifyAuth";
import {
    SPOTIFY_MAX_PLAY_URIS,
    type SpotifyDevice,
    type SpotifyPlayTrackRequest,
    type SpotifyPlaybackState,
    type SpotifyPlaylist,
    type SpotifyPlaylistTracksResult,
    type SpotifyTrack,
} from "../../../shared/extensions/spotify";

const SPOTIFY_API_BASE_URL = "https://api.spotify.com/v1";
const TOKEN_EXPIRY_BUFFER_MS = 60_000;
const HTTP_NO_CONTENT = 204;
const HTTP_UNAUTHORIZED = 401;
const PLAYLIST_PAGE_LIMIT = 50;
const LIBRARY_PAGE_LIMIT = 50;

// Injected at startup from settings or env. The client_id never changes for a
// given Axon build; it comes from the Spotify developer dashboard.
let spotifyClientId: string | null = null;

export const setClientId = (id: string): void => {
    spotifyClientId = id;
};

export const getClientId = (): string | null => spotifyClientId;

const getValidAccessToken = async (): Promise<string | null> => {
    const clientId = spotifyClientId;
    if (!clientId) return null;

    let tokens = loadTokens();
    if (!tokens) return null;

    // Refresh proactively so an in-flight request cannot race a token that
    // expires between the expiry check and Spotify receiving the request.
    if (Date.now() >= tokens.expiresAt - TOKEN_EXPIRY_BUFFER_MS) {
        tokens = await refreshAccessToken(clientId, tokens.refreshToken);
        if (!tokens) return null;
        saveTokens(tokens);
    }

    return tokens.accessToken;
};

const spotifyFetch = async (
    endpoint: string,
    options: RequestInit = {},
): Promise<Response> => {
    const token = await getValidAccessToken();
    if (!token) throw new Error("Not authenticated with Spotify.");

    const makeRequest = (accessToken: string) =>
        fetch(`${SPOTIFY_API_BASE_URL}${endpoint}`, {
            ...options,
            headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
                ...options.headers,
            },
        });

    let response = await makeRequest(token);

    if (response.status === HTTP_UNAUTHORIZED) {
        // Token may have been revoked or expired between our check and the
        // request. Attempt one silent refresh then retry; if it fails again the
        // session is genuinely gone and the renderer needs to re-authenticate.
        const clientId = spotifyClientId;
        const tokens = loadTokens();
        if (!clientId || !tokens) {
            throw new Error("Not authenticated with Spotify.");
        }

        const refreshed = await refreshAccessToken(
            clientId,
            tokens.refreshToken,
        );
        if (!refreshed) {
            throw new Error("Spotify session expired. Please reconnect.");
        }

        response = await makeRequest(refreshed.accessToken);
    }

    return response;
};

export const getMe = async (): Promise<{
    display_name: string;
    images: { url: string }[];
} | null> => {
    try {
        const res = await spotifyFetch("/me");
        if (!res.ok) return null;
        return (await res.json()) as {
            display_name: string;
            images: { url: string }[];
        };
    } catch {
        return null;
    }
};

export const getPlaybackState =
    async (): Promise<SpotifyPlaybackState | null> => {
        try {
            const res = await spotifyFetch("/me/player");
            // 204 means Spotify is active but nothing is playing or there is no
            // active device, which the renderer shows as an empty now-playing bar.
            if (res.status === HTTP_NO_CONTENT) return null;
            if (!res.ok) return null;
            return (await res.json()) as SpotifyPlaybackState;
        } catch {
            return null;
        }
    };

export const getDevices = async (): Promise<SpotifyDevice[]> => {
    const res = await spotifyFetch("/me/player/devices");
    if (!res.ok) return [];

    const data = (await res.json()) as { devices: SpotifyDevice[] };
    return data.devices;
};

export const getUserPlaylists = async (): Promise<SpotifyPlaylist[]> => {
    const playlists: SpotifyPlaylist[] = [];
    let url: string | null = `/me/playlists?limit=${PLAYLIST_PAGE_LIMIT}`;

    // Paginate through all playlists; the API caps each page at 50.
    while (url) {
        const endpoint = url.startsWith("https://")
            ? url.replace(SPOTIFY_API_BASE_URL, "")
            : url;

        const res = await spotifyFetch(endpoint);
        if (!res.ok) break;

        const page = (await res.json()) as {
            items: SpotifyPlaylist[];
            next: string | null;
        };
        playlists.push(...page.items);
        url = page.next;
    }

    return playlists;
};

export const getPlaylistTracks = async (
    playlistId: string,
    offset = 0,
): Promise<SpotifyPlaylistTracksResult> => {
    const res = await spotifyFetch(
        `/playlists/${playlistId}/tracks?limit=${PLAYLIST_PAGE_LIMIT}&offset=${offset}&fields=items(track(id,name,duration_ms,artists,album,uri)),total,next`,
    );

    if (!res.ok) return { items: [], total: 0, next: null };

    const data = (await res.json()) as {
        items: { track: SpotifyTrack | null }[];
        total: number;
        next: string | null;
    };

    return {
        // Spotify can return null track entries for local files or unavailable items.
        items: data.items
            .map((item) => item.track)
            .filter((track): track is SpotifyTrack => track !== null),
        total: data.total,
        next: data.next,
    };
};

export const getLikedTracks = async (
    offset = 0,
): Promise<SpotifyPlaylistTracksResult> => {
    const res = await spotifyFetch(
        `/me/tracks?limit=${LIBRARY_PAGE_LIMIT}&offset=${offset}&market=from_token`,
    );

    if (!res.ok) return { items: [], total: 0, next: null };

    const data = (await res.json()) as {
        items: { track: SpotifyTrack | null }[];
        total: number;
        next: string | null;
    };

    return {
        items: data.items
            .map((item) => item.track)
            .filter((track): track is SpotifyTrack => track !== null),
        total: data.total,
        next: data.next,
    };
};

export const play = async (
    request: SpotifyPlayTrackRequest,
): Promise<boolean> => {
    const body: Record<string, unknown> = {};
    if (request.contextUri) {
        // Playlist and album contexts let Spotify own the queue and advance
        // automatically beyond whatever Axon has loaded in memory.
        body.context_uri = request.contextUri;
        if (request.trackUri) {
            body.offset = { uri: request.trackUri };
        }
    } else if (request.uris && request.uris.length > 0) {
        // Liked Songs and other context-less lists use a bounded URI queue so
        // playback still advances instead of stopping after one track.
        body.uris = request.uris.slice(0, SPOTIFY_MAX_PLAY_URIS);
    } else if (request.trackUri) {
        body.uris = [request.trackUri];
    }

    const deviceQuery = request.deviceId
        ? `?device_id=${encodeURIComponent(request.deviceId)}`
        : "";
    const res = await spotifyFetch(`/me/player/play${deviceQuery}`, {
        method: "PUT",
        body: JSON.stringify(body),
    });

    return res.ok || res.status === HTTP_NO_CONTENT;
};

export const pause = async (): Promise<boolean> => {
    const res = await spotifyFetch("/me/player/pause", { method: "PUT" });
    return res.ok || res.status === HTTP_NO_CONTENT;
};

export const skipToNext = async (): Promise<boolean> => {
    const res = await spotifyFetch("/me/player/next", { method: "POST" });
    return res.ok || res.status === HTTP_NO_CONTENT;
};

export const skipToPrevious = async (): Promise<boolean> => {
    const res = await spotifyFetch("/me/player/previous", { method: "POST" });
    return res.ok || res.status === HTTP_NO_CONTENT;
};

export const seek = async (positionMs: number): Promise<boolean> => {
    const res = await spotifyFetch(
        `/me/player/seek?position_ms=${Math.floor(positionMs)}`,
        { method: "PUT" },
    );
    return res.ok || res.status === HTTP_NO_CONTENT;
};

export const setVolume = async (volumePercent: number): Promise<boolean> => {
    const clamped = Math.max(0, Math.min(100, Math.floor(volumePercent)));
    const res = await spotifyFetch(
        `/me/player/volume?volume_percent=${clamped}`,
        { method: "PUT" },
    );
    return res.ok || res.status === HTTP_NO_CONTENT;
};

export const setShuffle = async (state: boolean): Promise<boolean> => {
    const res = await spotifyFetch(`/me/player/shuffle?state=${state}`, {
        method: "PUT",
    });
    return res.ok || res.status === HTTP_NO_CONTENT;
};

export const setRepeat = async (
    state: "off" | "track" | "context",
): Promise<boolean> => {
    const res = await spotifyFetch(`/me/player/repeat?state=${state}`, {
        method: "PUT",
    });
    return res.ok || res.status === HTTP_NO_CONTENT;
};
