/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { open, readFile, stat } from "node:fs/promises";
import path from "path";

// Shared plumbing for the axon:// asset routes. Both the workspace ticket route
// (axon://local) and the extension package route (axon://extension) hand a
// ticket to a file resolver and stream the bytes back with the same headers, so
// an image referenced by a markdown preview, a video, and a PDF in the preview
// reader all load through identical security rules.

export const getAssetContentType = (filePath: string) => {
    const extension = path.extname(filePath).toLowerCase();
    if (extension === ".otf") return "font/otf";
    if (extension === ".ttf") return "font/ttf";
    if (extension === ".woff") return "font/woff";
    if (extension === ".woff2") return "font/woff2";
    if (extension === ".svg") return "image/svg+xml";
    if (extension === ".png") return "image/png";
    if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
    if (extension === ".webp") return "image/webp";
    if (extension === ".gif") return "image/gif";
    if (extension === ".avif") return "image/avif";
    if (extension === ".bmp") return "image/bmp";
    if (extension === ".ico") return "image/x-icon";
    if (extension === ".mp4") return "video/mp4";
    if (extension === ".webm") return "video/webm";
    if (extension === ".mov") return "video/quicktime";
    if (extension === ".m4v") return "video/x-m4v";
    if (extension === ".ogv") return "video/ogg";
    if (extension === ".pdf") return "application/pdf";
    return null;
};

export const allowedAssetProtocolOrigin = (origin: string | null) => {
    return (
        origin === null ||
        origin === "null" ||
        origin === "file://" ||
        origin === "http://127.0.0.1:5173" ||
        origin === "http://localhost:5173"
    );
};

interface ByteRange {
    start: number;
    end: number;
}

const parseSingleByteRange = (
    header: string,
    size: number,
): ByteRange | null => {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
    if (!match) return null;
    const [, startText, endText] = match;
    if (!startText && !endText) return null;

    if (!startText) {
        const suffixLength = Number(endText);
        if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0)
            return null;
        const start = Math.max(size - suffixLength, 0);
        return { start, end: size - 1 };
    }

    const start = Number(startText);
    if (!Number.isSafeInteger(start) || start < 0 || start >= size) return null;
    if (!endText) return { start, end: size - 1 };

    const requestedEnd = Number(endText);
    if (!Number.isSafeInteger(requestedEnd) || requestedEnd < start)
        return null;
    return { start, end: Math.min(requestedEnd, size - 1) };
};

const readFileSlice = async (filePath: string, start: number, end: number) => {
    const length = end - start + 1;
    const handle = await open(filePath, "r");
    try {
        const buffer = Buffer.alloc(length);
        let offset = 0;
        while (offset < length) {
            const { bytesRead } = await handle.read(
                buffer,
                offset,
                length - offset,
                start + offset,
            );
            if (bytesRead === 0) break;
            offset += bytesRead;
        }
        return buffer.subarray(0, offset);
    } finally {
        await handle.close();
    }
};

// resolveFilePath turns a ticket token into an absolute path, or null when the
// ticket is unknown or expired. The caller owns path authorization; this
// function only refuses to serve content types that would let a renderer pull
// local HTML or JS into a privileged origin. PDF is allowed specifically for
// the in-editor viewer and served with byte ranges so PDF.js can load pages
// without reading a large document into memory in one pass.
export const createAssetProtocolResponse = async (
    request: Request,
    resolveFilePath: (token: string) => string | null,
) => {
    const requestUrl = new URL(request.url);
    const token = requestUrl.pathname.split("/").filter(Boolean)[0] ?? "";
    const filePath = resolveFilePath(token);
    if (!filePath) {
        return new Response("Asset ticket is invalid or expired.", {
            status: 404,
        });
    }
    const contentType = getAssetContentType(filePath);
    const origin = request.headers.get("Origin");
    if (!allowedAssetProtocolOrigin(origin)) {
        return new Response("Origin is not allowed.", { status: 403 });
    }
    if (!contentType) {
        // The asset routes transport images, fonts, video, and PDF documents for
        // the in-editor previews. Refusing HTML, JS, and other document formats
        // prevents local HTML/JS or project secrets from being loaded into Axon's
        // privileged renderer origin.
        return new Response("Asset type is not allowed.", { status: 403 });
    }
    const headers = new Headers({
        "Access-Control-Allow-Origin": origin ?? "null",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Range",
        "Access-Control-Expose-Headers":
            "Content-Length, Content-Range, Accept-Ranges",
        "Cross-Origin-Resource-Policy": "same-site",
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Accept-Ranges": "bytes",
    });

    let fileSize: number;
    try {
        fileSize = (await stat(filePath)).size;
    } catch {
        return new Response("Asset was not found.", { status: 404 });
    }

    if (request.method === "HEAD") {
        headers.set("Content-Length", String(fileSize));
        return new Response(null, { status: 200, headers });
    }

    const rangeHeader = request.headers.get("Range");
    if (rangeHeader) {
        const range = parseSingleByteRange(rangeHeader, fileSize);
        if (!range) {
            headers.set("Content-Range", `bytes */${fileSize}`);
            return new Response(null, { status: 416, headers });
        }
        try {
            const body = await readFileSlice(filePath, range.start, range.end);
            headers.set(
                "Content-Range",
                `bytes ${range.start}-${range.end}/${fileSize}`,
            );
            headers.set("Content-Length", String(body.byteLength));
            return new Response(body, { status: 206, headers });
        } catch (err) {
            return new Response(
                err instanceof Error ? err.message : "Asset was not found.",
                {
                    status: 404,
                    headers,
                },
            );
        }
    }

    try {
        const body = await readFile(filePath);
        headers.set("Content-Length", String(body.byteLength));
        return new Response(body, { status: 200, headers });
    } catch (err) {
        return new Response(
            err instanceof Error ? err.message : "Asset was not found.",
            {
                status: 404,
                headers,
            },
        );
    }
};
