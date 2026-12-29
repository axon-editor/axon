/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    SPOTIFY_LIKED_SONGS_ID,
    SPOTIFY_MAX_PLAY_URIS,
    type SpotifyPlayTrackRequest,
    type SpotifyPlaylist,
    type SpotifyTrack,
} from "@axon-editor/shared/extensions/spotify";

// Regular playlists can use Spotify's playlist context so the service keeps
// advancing through the whole list. Liked Songs has no reliable context URI on
// every client, so it starts a URI queue from the clicked track and relies on
// the renderer's loaded slice to keep playback moving to the next song.
export const buildSpotifyTrackPlayRequest = (
    playlist: SpotifyPlaylist,
    tracks: SpotifyTrack[],
    trackIndex: number,
): SpotifyPlayTrackRequest => {
    const track = tracks[trackIndex];
    if (!track) return {};

    const needsUriQueue =
        playlist.id === SPOTIFY_LIKED_SONGS_ID || playlist.uri.trim() === "";
    if (needsUriQueue) {
        return {
            trackUri: track.uri,
            uris: tracks
                .slice(trackIndex, trackIndex + SPOTIFY_MAX_PLAY_URIS)
                .map((candidate) => candidate.uri),
        };
    }

    return {
        trackUri: track.uri,
        contextUri: playlist.uri,
    };
};
