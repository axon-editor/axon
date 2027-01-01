/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { afterEach, describe, expect, it, vi } from "vitest";
import {
    configureToastHost,
    type ToastHost,
} from "../../../../../api/toast/host/toastHost";
import { createToastCapability } from "./toastCapability";

const EXTENSION_ID = "axon.test.toasts";
const RENDERER_ID = 17;

const createHost = (): ToastHost => ({
    show: vi.fn(async () => ({ ok: true, message: "Showed toast." })),
    dismiss: vi.fn(async () => ({ ok: true, message: "Dismissed toast." })),
    handleResult: vi.fn(),
});

afterEach(() => {
    configureToastHost(null);
});

describe("createToastCapability", () => {
    it("pins the extension id and invoking renderer for show and dismiss", async () => {
        const host = createHost();
        configureToastHost(host);
        const capability = createToastCapability(
            EXTENSION_ID,
            () => RENDERER_ID,
        );

        await expect(
            capability.show({
                message: "Indexed workspace.",
                action: {
                    type: "openMarkdown",
                    label: "Notes",
                    url: "https://raw.githubusercontent.com/a/b.md",
                },
            }),
        ).resolves.toEqual({ ok: true, message: "Showed toast." });
        await expect(
            capability.dismiss({ id: "toast-1" }),
        ).resolves.toEqual({ ok: true, message: "Dismissed toast." });

        expect(host.show).toHaveBeenCalledWith(RENDERER_ID, EXTENSION_ID, {
            message: "Indexed workspace.",
            action: {
                type: "openMarkdown",
                label: "Notes",
                url: "https://raw.githubusercontent.com/a/b.md",
            },
        });
        expect(host.dismiss).toHaveBeenCalledWith(
            RENDERER_ID,
            EXTENSION_ID,
            { id: "toast-1" },
        );
    });

    it("fails cleanly when the toast host is not configured", async () => {
        const capability = createToastCapability(EXTENSION_ID, () => null);

        await expect(capability.show({ message: "Hello." })).resolves.toEqual({
            ok: false,
            message: "The toast host is not configured.",
        });
        await expect(capability.dismiss({ id: "toast-1" })).resolves.toEqual({
            ok: false,
            message: "The toast host is not configured.",
        });
    });
});
