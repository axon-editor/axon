/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Dedicated About window entry. Like the Settings and Terminal surfaces this
// avoids booting the editor shell, Monaco, and extension startup just to show
// the version and runtime information for the current Axon build.

import { createRoot } from "react-dom/client";
import "@fontsource-variable/fira-code/wght.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/ibm-plex-sans/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./index.css";
import "./App.css";
import AboutSurfaceRoot from "./about/AboutSurfaceRoot";

// The static drag strip lives in about.html so the window stays draggable
// during startup. Once React is mounted, the About header owns the drag region
// and this strip must get out of the way.
document.body.classList.add("axon-react-ready");

function renderStartupFailure(err: unknown) {
    const message =
        err instanceof Error ? err.message : "Unknown startup error.";
    document.getElementById("root")!.innerHTML = `
    <div class="about-startup-failure">
      <div class="about-startup-failure__card">
        <div class="about-startup-failure__title">About could not start</div>
        <div class="about-startup-failure__message">${message.replace(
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
                "The About preload is not available. Open About through the Axon application menu, not the raw Vite browser URL.",
            );
        }

        createRoot(document.getElementById("root")!).render(
            <AboutSurfaceRoot />,
        );
    } catch (err) {
        console.error("failed to boot the about surface:", err);
        renderStartupFailure(err);
    }
}

void boot();
