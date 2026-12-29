/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

const WAVE_BAR_COUNT = 5;

interface Props {
    active: boolean;
    className?: string;
    label?: string;
}

const SpotifyWave = ({ active, className = "", label }: Props) => {
    const bars = Array.from({ length: WAVE_BAR_COUNT }, (_, index) => index);

    return (
        <span
            className={`axon-spotify-wave ${active ? "axon-spotify-wave--active" : ""} ${className}`}
            aria-label={label ?? (active ? "Playing" : "Paused")}
            tabIndex={label ? 0 : undefined}
        >
            {bars.map((bar) => (
                <span key={bar} className="axon-spotify-wave__bar" />
            ))}
            {label && (
                <span className="axon-spotify-wave__label">{label}</span>
            )}
        </span>
    );
};

export default SpotifyWave;
