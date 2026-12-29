/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    SPOTIFY_LIKED_SONGS_ID,
    SPOTIFY_MAX_PLAY_URIS,
    type SpotifyPlaylist,
    type SpotifyTrack,
} from "@axon-editor/shared/extensions/spotify";
import { buildSpotifyTrackPlayRequest } from "./spotifyPlaybackRequest";

const createPlaylist = (
    overrides: Partial<SpotifyPlaylist> = {},
): SpotifyPlaylist => ({
    id: "playlist-1",
    name: "Playlist",
    description: "",
    images: [],
    tracks: { total: 3 },
    uri: "spotify:playlist:playlist-1",
    owner: { display_name: "Owner" },
    ...overrides,
});

const createTrack = (index: number): SpotifyTrack => ({
    id: `track-${index}`,
    name: `Track ${index}`,
    duration_ms: 1000,
    artists: [],
    album: { id: "album", name: "Album", images: [] },
    uri: `spotify:track:${index}`,
});

describe("buildSpotifyTrackPlayRequest", () => {
    it("uses the playlist context for regular playlists", () => {
        const playlist = createPlaylist();
        const tracks = [createTrack(0), createTrack(1), createTrack(2)];

        expect(buildSpotifyTrackPlayRequest(playlist, tracks, 1)).toEqual({
            trackUri: "spotify:track:1",
            contextUri: "spotify:playlist:playlist-1",
        });
    });

    it("uses a bounded URI queue for Liked Songs starting at the clicked track", () => {
        const playlist = createPlaylist({
            id: SPOTIFY_LIKED_SONGS_ID,
            uri: "",
        });
        const tracks = Array.from(
            { length: SPOTIFY_MAX_PLAY_URIS + 5 },
            (_, index) => createTrack(index),
        );

        const request = buildSpotifyTrackPlayRequest(playlist, tracks, 2);
        expect(request.trackUri).toBe("spotify:track:2");
        expect(request.contextUri).toBeUndefined();
        expect(request.uris).toHaveLength(SPOTIFY_MAX_PLAY_URIS);
        expect(request.uris?.[0]).toBe("spotify:track:2");
        expect(request.uris?.at(-1)).toBe(
            `spotify:track:${2 + SPOTIFY_MAX_PLAY_URIS - 1}`,
        );
    });

    it("falls back to a URI queue when a playlist has no context URI", () => {
        const playlist = createPlaylist({ uri: "" });
        const tracks = [createTrack(0), createTrack(1)];

        expect(buildSpotifyTrackPlayRequest(playlist, tracks, 0)).toEqual({
            trackUri: "spotify:track:0",
            uris: ["spotify:track:0", "spotify:track:1"],
        });
    });

    it("returns an empty request when the track index is missing", () => {
        const playlist = createPlaylist();
        expect(buildSpotifyTrackPlayRequest(playlist, [], 0)).toEqual({});
    });
});
