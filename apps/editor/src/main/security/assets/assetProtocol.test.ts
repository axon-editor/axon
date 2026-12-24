/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
    createAssetProtocolResponse,
    getAssetContentType,
} from "./assetProtocol";

describe("getAssetContentType", () => {
    it("serves the media a markdown preview or README can reference", () => {
        expect(getAssetContentType("shot.png")).toBe("image/png");
        expect(getAssetContentType("logo.svg")).toBe("image/svg+xml");
        expect(getAssetContentType("clip.webm")).toBe("video/webm");
        expect(getAssetContentType("paper.PDF")).toBe("application/pdf");
    });

    it("refuses document and script content types", () => {
        // A markdown link or image must never be able to pull local HTML or JS into
        // the privileged renderer origin.
        expect(getAssetContentType("notes.md")).toBeNull();
        expect(getAssetContentType("app.js")).toBeNull();
        expect(getAssetContentType("secrets.env")).toBeNull();
    });
});

describe("createAssetProtocolResponse", () => {
    it("streams the resolved file with its content type", async () => {
        const directory = await mkdtemp(path.join(tmpdir(), "axon-asset-"));
        const imagePath = path.join(directory, "shot.png");
        await writeFile(imagePath, Buffer.from([137, 80, 78, 71]));

        const response = await createAssetProtocolResponse(
            new Request("axon://local/ticket", { headers: { Origin: "null" } }),
            (token) => (token === "ticket" ? imagePath : null),
        );

        expect(response.status).toBe(200);
        expect(response.headers.get("Content-Type")).toBe("image/png");
        expect(response.headers.get("Accept-Ranges")).toBe("bytes");
        expect(response.headers.get("Content-Length")).toBe("4");
        expect(new Uint8Array(await response.arrayBuffer())).toEqual(
            new Uint8Array([137, 80, 78, 71]),
        );
    });

    it("answers HEAD with metadata and no body", async () => {
        const directory = await mkdtemp(path.join(tmpdir(), "axon-asset-"));
        const pdfPath = path.join(directory, "paper.pdf");
        await writeFile(pdfPath, "%PDF-1.7");

        const response = await createAssetProtocolResponse(
            new Request("axon://local/ticket", {
                method: "HEAD",
                headers: { Origin: "null" },
            }),
            () => pdfPath,
        );

        expect(response.status).toBe(200);
        expect(response.headers.get("Content-Type")).toBe("application/pdf");
        expect(response.headers.get("Content-Length")).toBe("8");
        expect(response.body).toBeNull();
    });

    it("serves byte ranges so PDF.js can page through large files", async () => {
        const directory = await mkdtemp(path.join(tmpdir(), "axon-asset-"));
        const pdfPath = path.join(directory, "paper.pdf");
        await writeFile(pdfPath, Buffer.from("0123456789"));

        const range = await createAssetProtocolResponse(
            new Request("axon://local/ticket", {
                headers: { Origin: "null", Range: "bytes=2-5" },
            }),
            () => pdfPath,
        );
        expect(range.status).toBe(206);
        expect(range.headers.get("Content-Range")).toBe("bytes 2-5/10");
        expect(range.headers.get("Content-Length")).toBe("4");
        expect(await range.text()).toBe("2345");

        const suffix = await createAssetProtocolResponse(
            new Request("axon://local/ticket", {
                headers: { Origin: "null", Range: "bytes=-3" },
            }),
            () => pdfPath,
        );
        expect(suffix.status).toBe(206);
        expect(suffix.headers.get("Content-Range")).toBe("bytes 7-9/10");
        expect(await suffix.text()).toBe("789");

        const openEnded = await createAssetProtocolResponse(
            new Request("axon://local/ticket", {
                headers: { Origin: "null", Range: "bytes=7-" },
            }),
            () => pdfPath,
        );
        expect(openEnded.status).toBe(206);
        expect(openEnded.headers.get("Content-Range")).toBe("bytes 7-9/10");
        expect(await openEnded.text()).toBe("789");
    });

    it("rejects malformed or unsatisfiable ranges with 416", async () => {
        const directory = await mkdtemp(path.join(tmpdir(), "axon-asset-"));
        const pdfPath = path.join(directory, "paper.pdf");
        await writeFile(pdfPath, Buffer.from("short"));

        const unsatisfiable = await createAssetProtocolResponse(
            new Request("axon://local/ticket", {
                headers: { Origin: "null", Range: "bytes=99-100" },
            }),
            () => pdfPath,
        );
        expect(unsatisfiable.status).toBe(416);
        expect(unsatisfiable.headers.get("Content-Range")).toBe("bytes */5");

        const multiple = await createAssetProtocolResponse(
            new Request("axon://local/ticket", {
                headers: { Origin: "null", Range: "bytes=0-1,3-4" },
            }),
            () => pdfPath,
        );
        expect(multiple.status).toBe(416);
    });

    it("answers 404 for an unknown ticket and 403 for a blocked origin", async () => {
        const directory = await mkdtemp(path.join(tmpdir(), "axon-asset-"));
        const imagePath = path.join(directory, "shot.png");
        await writeFile(imagePath, Buffer.from([1, 2, 3]));

        const unknown = await createAssetProtocolResponse(
            new Request("axon://local/missing", {
                headers: { Origin: "null" },
            }),
            () => null,
        );
        expect(unknown.status).toBe(404);

        const blocked = await createAssetProtocolResponse(
            new Request("axon://local/ticket", {
                headers: { Origin: "https://evil.example" },
            }),
            () => imagePath,
        );
        expect(blocked.status).toBe(403);
    });

    it("refuses to serve a file whose type is not an asset", async () => {
        const directory = await mkdtemp(path.join(tmpdir(), "axon-asset-"));
        const scriptPath = path.join(directory, "payload.js");
        await writeFile(scriptPath, "console.log(1)");

        const response = await createAssetProtocolResponse(
            new Request("axon://local/ticket", { headers: { Origin: "null" } }),
            () => scriptPath,
        );

        expect(response.status).toBe(403);
    });
});
