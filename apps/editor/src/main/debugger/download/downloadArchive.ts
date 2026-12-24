/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createHash } from "crypto";
import https from "https";

const DEFAULT_MAX_DOWNLOAD_BYTES = 80 * 1024 * 1024;
const DEFAULT_MAX_REDIRECTS = 3;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_TIMEOUT_MS = 30_000;
const RETRY_DELAYS_MS = [500, 1_500, 3_500];

export interface ManagedDownloadOptions {
    url: string;
    sha256: string;
    maxBytes?: number;
    maxRedirects?: number;
    maxRetries?: number;
    timeoutMs?: number;
}

export async function downloadVerifiedArchive(options: ManagedDownloadOptions) {
    const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        try {
            const archive = await downloadAttempt(options, 0);
            const digest = createHash("sha256").update(archive).digest("hex");
            if (digest !== options.sha256)
                throw new Error(
                    "The downloaded archive failed SHA-256 verification.",
                );
            return archive;
        } catch (error) {
            lastError =
                error instanceof Error
                    ? error
                    : new Error("Managed download failed.");
            if (attempt === maxRetries) break;
            // A short backoff handles transient Wi-Fi and CDN failures without making
            // the renderer responsible for retrying an installation request.
            await new Promise((resolve) =>
                setTimeout(
                    resolve,
                    RETRY_DELAYS_MS[
                        Math.min(attempt, RETRY_DELAYS_MS.length - 1)
                    ],
                ),
            );
        }
    }

    throw new Error(
        `${lastError?.message ?? "Managed download failed."} Retried ${maxRetries} times.`,
    );
}

function downloadAttempt(
    options: ManagedDownloadOptions,
    redirectCount: number,
): Promise<Buffer> {
    const maxBytes = options.maxBytes ?? DEFAULT_MAX_DOWNLOAD_BYTES;
    const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    return new Promise((resolve, reject) => {
        const request = https.get(options.url, (response) => {
            if (
                response.statusCode &&
                response.statusCode >= 300 &&
                response.statusCode < 400 &&
                response.headers.location
            ) {
                response.resume();
                if (redirectCount >= maxRedirects) {
                    reject(
                        new Error(
                            "Managed download exceeded the redirect limit.",
                        ),
                    );
                    return;
                }
                // Release hosts occasionally return a relative redirect. Resolving it
                // against the current URL keeps the retry path valid without allowing
                // a malformed location to escape into the HTTPS client.
                let redirectedUrl: string;
                try {
                    redirectedUrl = new URL(
                        response.headers.location,
                        options.url,
                    ).toString();
                } catch {
                    reject(
                        new Error(
                            "Managed download received an invalid redirect URL.",
                        ),
                    );
                    return;
                }
                void downloadAttempt(
                    { ...options, url: redirectedUrl },
                    redirectCount + 1,
                ).then(resolve, reject);
                return;
            }
            if (response.statusCode !== 200) {
                response.resume();
                reject(
                    new Error(
                        `Managed download failed with HTTP ${response.statusCode ?? "unknown"}.`,
                    ),
                );
                return;
            }
            const chunks: Buffer[] = [];
            let totalBytes = 0;
            response.on("data", (chunk: Buffer) => {
                totalBytes += chunk.length;
                if (totalBytes > maxBytes) {
                    response.destroy(
                        new Error("Managed download exceeded the size limit."),
                    );
                    return;
                }
                chunks.push(chunk);
            });
            response.once("end", () => resolve(Buffer.concat(chunks)));
            response.once("error", reject);
        });
        request.setTimeout(timeoutMs, () =>
            request.destroy(new Error("Managed download timed out.")),
        );
        request.once("error", reject);
    });
}
