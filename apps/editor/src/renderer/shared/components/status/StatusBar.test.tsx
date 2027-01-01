/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type ComponentProps } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
} from "vitest";
import StatusBar from "./StatusBar";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const createProps = (): ComponentProps<typeof StatusBar> => ({
    activeFile: "/workspace/src/app.ts",
    codeSnapshotAvailable: true,
    hasWorkspace: true,
    language: "typescript",
    vimMode: null,
    languageToolsOpen: false,
    cursor: { line: 1, col: 1 },
    sidebarCollapsed: false,
    terminalOpen: false,
    aiEnabled: true,
    agentSidebarOpen: false,
    bottomPanelOpen: false,
    bottomPanelTab: "problems",
    problemCount: 0,
    errorCount: 0,
    warningCount: 0,
    gitBranch: "main",
    gitChangeCount: 0,
    gitGraphOpen: false,
    showGitGraph: true,
    showWorkspaceStats: false,
    workspaceStats: null,
    themeTokens: {
        "status_bar.background": "#111111",
    } as ComponentProps<typeof StatusBar>["themeTokens"],
    onToggleSidebar: () => {},
    onOpenWorkspaceSearch: () => {},
    onToggleTerminal: () => {},
    onToggleAgentSidebar: () => {},
    onOpenProblems: () => {},
    onOpenBottomPanel: () => {},
    onOpenCodeSnapshot: () => {},
    onOpenLanguageTools: () => {},
    onOpenSourceControl: () => {},
    onOpenGitGraph: () => {},
    onOpenTests: () => {},
    onViewChange: () => {},
    planningEnabled: false,
    view: "files",
    spotifyPlaying: false,
});

describe("StatusBar Git Graph control", () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    });

    afterAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    });

    beforeEach(() => {
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
    });

    it("shows the Git Graph button for a workspace", () => {
        act(() => root.render(<StatusBar {...createProps()} />));

        expect(
            container.querySelector('[aria-label="Open Git Graph"]'),
        ).not.toBeNull();
    });

    it("hides only the Git Graph button when its setting is off", () => {
        act(() =>
            root.render(<StatusBar {...createProps()} showGitGraph={false} />),
        );

        expect(
            container.querySelector('[aria-label="Open Git Graph"]'),
        ).toBeNull();
        expect(
            container.querySelector('[aria-label="Source control"]'),
        ).not.toBeNull();
    });

    it("hides the Git Graph button after its setting turns off", async () => {
        const props = createProps();
        act(() => root.render(<StatusBar {...props} />));
        expect(
            container.querySelector('[aria-label="Open Git Graph"]'),
        ).not.toBeNull();

        act(() => root.render(<StatusBar {...props} showGitGraph={false} />));
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 250));
        });

        expect(
            container.querySelector('[aria-label="Open Git Graph"]'),
        ).toBeNull();
        expect(
            container.querySelector('[aria-label="Source control"]'),
        ).not.toBeNull();
    });
});

describe("StatusBar Vim mode indicator", () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    });

    afterAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    });

    beforeEach(() => {
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
    });

    it("shows the active Vim mode label when enabled", () => {
        act(() =>
            root.render(<StatusBar {...createProps()} vimMode="visual-line" />),
        );

        expect(container.textContent).toContain("V-LINE");
    });

    it("hides the label when Vim keybindings are disabled", () => {
        act(() => root.render(<StatusBar {...createProps()} vimMode={null} />));

        expect(container.textContent).not.toContain("NORMAL");
        expect(container.textContent).not.toContain("INSERT");
    });
});
