/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { isExternalHandlerUrl, isHttpsUrl } from "./externalUrl";

describe("externalUrl", () => {
    it("accepts only https URLs for remote fetches and images", () => {
        expect(isHttpsUrl("https://raw.githubusercontent.com/a/b.md")).toBe(
            true,
        );
        expect(isHttpsUrl("HTTPS://example.com")).toBe(true);
        expect(isHttpsUrl("http://example.com")).toBe(false);
        expect(isHttpsUrl("javascript:alert(1)")).toBe(false);
        expect(isHttpsUrl("not a url")).toBe(false);
    });

    it("accepts external web, mail, and phone links", () => {
        expect(isExternalHandlerUrl("https://axon.dev/docs")).toBe(true);
        expect(isExternalHandlerUrl("HTTP://EXAMPLE.COM")).toBe(true);
        expect(isExternalHandlerUrl("mailto:hello@axon.dev")).toBe(true);
        expect(isExternalHandlerUrl("tel:+12345")).toBe(true);
    });

    it("rejects local, privileged, and malformed links", () => {
        expect(isExternalHandlerUrl("javascript:alert(1)")).toBe(false);
        expect(isExternalHandlerUrl("file:///tmp/notes.md")).toBe(false);
        expect(isExternalHandlerUrl("axon://local/ticket")).toBe(false);
        expect(isExternalHandlerUrl("#anchor")).toBe(false);
        expect(isExternalHandlerUrl("relative/path.md")).toBe(false);
    });
});
