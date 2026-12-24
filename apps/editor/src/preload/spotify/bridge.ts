/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import type {
    SpotifyActionResult,
    SpotifyAuthResult,
    SpotifyDevicesResult,
    SpotifyPlaybackResult,
    SpotifyPlaylistsResult,
    SpotifyPlayTrackRequest,
    SpotifyStatusResult,
    SpotifyTracksResult,
} from "../../shared/extensions/spotify";

export const createSpotifyBridge = () => ({
    auth: (): Promise<SpotifyAuthResult> => ipcRenderer.invoke("spotify:auth"),
    disconnect: (): Promise<SpotifyActionResult> =>
        ipcRenderer.invoke("spotify:disconnect"),
    getStatus: (): Promise<SpotifyStatusResult> =>
        ipcRenderer.invoke("spotify:status"),
    getPlaylists: (): Promise<SpotifyPlaylistsResult> =>
        ipcRenderer.invoke("spotify:playlists"),
    getPlaylistTracks: (
        playlistId: string,
        offset: number,
    ): Promise<{
        ok: boolean;
        items: unknown[];
        total: number;
        next: string | null;
    }> => ipcRenderer.invoke("spotify:playlistTracks", playlistId, offset),
    getLikedTracks: (offset: number): Promise<SpotifyTracksResult> =>
        ipcRenderer.invoke("spotify:likedTracks", offset),
    getPlaybackState: (): Promise<SpotifyPlaybackResult> =>
        ipcRenderer.invoke("spotify:playbackState"),
    getDevices: (): Promise<SpotifyDevicesResult> =>
        ipcRenderer.invoke("spotify:devices"),
    play: (request: SpotifyPlayTrackRequest): Promise<SpotifyActionResult> =>
        ipcRenderer.invoke("spotify:play", request),
    pause: (): Promise<SpotifyActionResult> =>
        ipcRenderer.invoke("spotify:pause"),
    next: (): Promise<SpotifyActionResult> =>
        ipcRenderer.invoke("spotify:next"),
    previous: (): Promise<SpotifyActionResult> =>
        ipcRenderer.invoke("spotify:previous"),
    seek: (positionMs: number): Promise<SpotifyActionResult> =>
        ipcRenderer.invoke("spotify:seek", positionMs),
    setVolume: (volumePercent: number): Promise<SpotifyActionResult> =>
        ipcRenderer.invoke("spotify:setVolume", volumePercent),
    setShuffle: (state: boolean): Promise<SpotifyActionResult> =>
        ipcRenderer.invoke("spotify:setShuffle", state),
    setRepeat: (
        state: "off" | "track" | "context",
    ): Promise<SpotifyActionResult> =>
        ipcRenderer.invoke("spotify:setRepeat", state),
    onConnected: (callback: () => void) => {
        const handler = () => callback();
        ipcRenderer.on("spotify:connected", handler);
        // Return cleanup so React useEffect can remove the listener on unmount.
        return () => ipcRenderer.removeListener("spotify:connected", handler);
    },
});
