/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// This picker only renders live Spotify Connect devices. The owning hook stores
// the selected device's name and type, then maps that identity back to a current
// device ID whenever Spotify refreshes the list.
import { RefreshCw, Speaker } from "lucide-react";
import type { SpotifyDevice } from "@axon-editor/shared/extensions/spotify";
import Tooltip from "@axon-editor/renderer/shared/components/primitives/Tooltip";
import SearchSelect, {
    type SearchSelectItem,
} from "@axon-editor/base/components/SearchSelect";

interface Props {
    devices: SpotifyDevice[];
    selectedDeviceId: string | null;
    loading: boolean;
    compact?: boolean;
    onSelectDevice: (deviceId: string | null) => void;
    onRefreshDevices: () => Promise<void>;
}

const deviceLabel = (device: SpotifyDevice) =>
    `${device.name}${device.is_active ? " active" : ""}`;

const NO_DEVICE_VALUE = "__none";

const SpotifyDeviceSelector = ({
    devices,
    selectedDeviceId,
    loading,
    compact = false,
    onSelectDevice,
    onRefreshDevices,
}: Props) => {
    const selectableDevices = devices.filter(
        (device) => device.id && !device.is_restricted,
    );
    const items: SearchSelectItem<string>[] = selectableDevices.map(
        (device) => ({
            value: device.id ?? NO_DEVICE_VALUE,
            label: deviceLabel(device),
            description: device.type,
        }),
    );
    const placeholder =
        selectableDevices.length > 0
            ? "Choose device"
            : loading
              ? "Loading devices"
              : "Open Spotify on a device";

    return (
        <div
            className={`flex items-center gap-2 ${compact ? "px-0" : "px-3 py-2"}`}
        >
            <Speaker
                size={12}
                className="shrink-0 text-[var(--axon-editor-foreground)] opacity-45"
            />
            <div className="min-w-0 flex-1">
                <SearchSelect
                    value={selectedDeviceId ?? NO_DEVICE_VALUE}
                    items={items}
                    onChange={(value) =>
                        onSelectDevice(value === NO_DEVICE_VALUE ? null : value)
                    }
                    ariaLabel="Spotify playback device"
                    placeholder={placeholder}
                    emptyLabel={
                        loading ? "Loading devices" : "No devices found"
                    }
                />
            </div>
            <Tooltip label="Refresh Spotify devices" side="top">
                <button
                    type="button"
                    onClick={() => void onRefreshDevices()}
                    aria-label="Refresh Spotify devices"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--axon-editor-foreground)] opacity-45 transition-colors hover:bg-[var(--axon-panel-overlay-hover)] hover:text-[var(--axon-syntax-function)] hover:opacity-100"
                >
                    <RefreshCw
                        size={12}
                        className={loading ? "animate-spin" : ""}
                    />
                </button>
            </Tooltip>
        </div>
    );
};

export default SpotifyDeviceSelector;
