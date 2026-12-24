/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Images are downscaled to at most this many pixels on their longest edge.
// That keeps typical screenshots sharp on the board while staying far under
// the main-process data URL cap.
const MAX_IMAGE_DIMENSION = 1600;
// Small originals are stored untouched so crisp PNG text and animated GIFs
// survive import without a canvas round trip.
const MAX_ORIGINAL_BYTES = 800_000;
const IMAGE_REENCODE_QUALITY = 0.9;
const ALLOWED_IMAGE_TYPES = new Set([
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/gif",
]);

export interface BoardImageSource {
    src: string;
    width: number;
    height: number;
}

const readAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
        // FileReader is available in the sandboxed renderer and avoids routing
        // image bytes through IPC twice. Errors only carry a generic message
        // because the caller silently skips unreadable files.
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read image"));
        reader.readAsDataURL(file);
    });

const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
        // Decoding through an Image element gives naturalWidth/Height and also
        // validates that the browser can actually paint the data URL.
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Could not decode image"));
        image.src = src;
    });

// Images live inside the board database payload, so anything larger than a
// small original is downscaled and recompressed before saving. Keeping the
// original for small files preserves GIF animation and crisp screenshots.
export async function readBoardImageFile(
    file: File,
): Promise<BoardImageSource | null> {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        // SVG is intentionally absent: inline SVG can carry scripts, and the
        // board only needs raster pastes.
        return null;
    }
    try {
        const original = await readAsDataUrl(file);
        const image = await loadImage(original);
        const width = image.naturalWidth;
        const height = image.naturalHeight;
        // Zero dimensions mean a broken or unsupported decode; skip the file
        // rather than creating a zero-sized box that cannot be selected.
        if (!width || !height) return null;
        const scale = Math.min(
            1,
            MAX_IMAGE_DIMENSION / Math.max(width, height),
        );
        if (scale === 1 && file.size <= MAX_ORIGINAL_BYTES) {
            // Fast path: small, already display-sized images keep their original
            // encoding and animation.
            return { src: original, width, height };
        }
        const canvas = document.createElement("canvas");
        // Rounding can produce 0 for an extreme panorama; clamp to at least one
        // pixel so toDataURL still returns a valid image.
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext("2d");
        if (!context) return null;
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        // PNGs stay PNG to preserve transparency and sharp UI text; everything
        // else goes to webp for much smaller data URLs at the same quality.
        const format = file.type === "image/png" ? "image/png" : "image/webp";
        return {
            src: canvas.toDataURL(format, IMAGE_REENCODE_QUALITY),
            width: canvas.width,
            height: canvas.height,
        };
    } catch {
        // Any read or decode failure returns null so one bad file in a multi-file
        // drop does not abort the rest of the batch.
        return null;
    }
}
