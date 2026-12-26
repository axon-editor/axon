/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Dedicated Extensions window entry. It boots only the marketplace surface and
// its theme context, without Monaco, editor tabs, LSP workers, or extension
// startup activation running in this renderer.

import { createRoot } from "react-dom/client";
import "@fontsource-variable/fira-code/wght.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/ibm-plex-sans/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./index.css";
import "./App.css";
import ExtensionsSurfaceRoot from "@axon-editor/workbench/contrib/extensions/window/ExtensionsSurfaceRoot";

document.body.classList.add("axon-react-ready");

function renderStartupFailure(err: unknown) {
    const message =
        err instanceof Error ? err.message : "Unknown startup error.";
    document.getElementById("root")!.innerHTML = `
    <div class="settings-startup-failure">
      <div class="settings-startup-failure__card">
        <div class="settings-startup-failure__title">Extensions could not start</div>
        <div class="settings-startup-failure__message">${message.replace(
            /[&<>"']/g,
            (char) =>
                ({
                    "&": "&amp;",
                    "<": "&lt;",
                    ">": "&gt;",
                    '"': "&quot;",
                    "'": "&#39;",
                })[char] ?? char,
        )}</div>
      </div>
    </div>
  `;
}

async function boot() {
    try {
        const axonApi = window.axon;
        if (!axonApi) {
            throw new Error(
                "The Extensions preload is not available. Open Extensions through the Axon editor, not the raw Vite browser URL.",
            );
        }

        createRoot(document.getElementById("root")!).render(
            <ExtensionsSurfaceRoot />,
        );
    } catch (err) {
        console.error("failed to boot the extensions surface:", err);
        renderStartupFailure(err);
    }
}

void boot();
