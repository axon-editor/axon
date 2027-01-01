/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/// <reference lib="es2022" />

import { type AgentRegistry } from "@axon/agent-api";
import { type DebugRegistry as DebugHostRegistry } from "@axon/debug-api";
import { type GitRegistry } from "@axon/git-api";
import { type LanguagesRegistry } from "@axon/languages-api";
import { type OutputRegistry } from "@axon/output-api";
import { type ToastRegistry } from "@axon/toast-api";
import { type PreviewRegistry } from "@axon/previews-api";
import { type SettingsRegistry } from "@axon/settings-api";
import { type StorageRegistry } from "@axon/storage-api";
import { type TabsRegistry } from "@axon/tabs-api";
import { type TasksRegistry } from "@axon/tasks-api";
import { type TerminalRegistry } from "@axon/terminal-api";
import { type TestingRegistry } from "@axon/testing-api";
import { type WebviewRegistry } from "@axon/webview-api";
import { type WorkspaceRegistry } from "@axon/workspace-api";

export interface Disposable {
    dispose(): void;
}

export interface ExtensionContext {
    extensionId: string;
    extensionPath: string;
    globalStoragePath: string;
    workspaceStoragePath: string | null;
    subscriptions: Disposable[];
}

export interface CommandRegistry {
    registerCommand(
        commandId: string,
        handler: (...args: unknown[]) => unknown | Promise<unknown>,
    ): Disposable;
    executeCommand<T = unknown>(
        commandId: string,
        ...args: unknown[]
    ): Promise<T>;
}

export interface ViewRegistry {
    registerSidebarView(
        viewId: string,
        provider: ExtensionViewProvider,
    ): Disposable;
    registerPanelView(
        viewId: string,
        provider: ExtensionViewProvider,
    ): Disposable;
}

export interface ExtensionViewProvider {
    render(surface: ExtensionViewSurface): void | Disposable;
}

export interface ExtensionViewSurface {
    mount(element: unknown): void;
    unmount(): void;
}

export interface DebugRegistry extends DebugHostRegistry {
    registerDebugProvider(
        debugType: string,
        provider: ExtensionDebugProvider,
    ): Disposable;
}

export interface ExtensionDebugProvider {
    resolveConfiguration(
        configuration: Record<string, unknown>,
    ): Record<string, unknown> | Promise<Record<string, unknown>>;
}

export interface AxonExtensionApi {
    commands: CommandRegistry;
    views: ViewRegistry;
    // Terminals are owned by @axon/terminal-api and routed to the renderer that
    // invoked the extension command.
    terminals: TerminalRegistry;
    // Debugging is owned by @axon/debug-api; Axon owns adapter executables,
    // session ownership, root containment, and the Debugger modal.
    debug: DebugRegistry;
    // Workspace access is owned by @axon/workspace-api; Axon owns trust checks,
    // root containment, search, indexing, and file-change watchers.
    workspace: WorkspaceRegistry;
    // Git access is owned by @axon/git-api; Axon owns repository discovery,
    // Git execution, workspace capabilities, and the Source Control surfaces.
    git: GitRegistry;
    // Settings are owned by @axon/settings-api; Axon owns validation, persistence,
    // live preview broadcasts, and the concrete Settings tab or window.
    settings: SettingsRegistry;
    // Tasks are owned by @axon/tasks-api; Axon owns task discovery, command
    // validation, process lifecycle, Output routing, and the Task Runner modal.
    tasks: TasksRegistry;
    // Testing is owned by @axon/testing-api; Axon owns discovery, commands,
    // process trees, event routing, and the Test Explorer modal.
    testing: TestingRegistry;
    // Languages are owned by @axon/languages-api; Axon owns server executables,
    // lifecycle, workspace containment, diagnostics, and the Language Tools modal.
    languages: LanguagesRegistry;
    // Webviews are owned by @axon/webview-api; Axon owns extension lookup,
    // localhost serving, tab placement, and iframe sandboxing.
    webview: WebviewRegistry;
    // Storage is owned by @axon/storage-api; Axon owns storage paths,
    // validation, atomic writes, and workspace authorization.
    storage: StorageRegistry;
    // Output is owned by @axon/output-api; Axon owns the bounded output buffer,
    // source attribution, and the Output panel.
    output: OutputRegistry;
    // Toasts are owned by @axon/toast-api; Axon owns validation, timing, action
    // routing, remote Markdown fetching, and the workbench viewport.
    toasts: ToastRegistry;
    // Previews are owned by @axon/previews-api; the extension API only exposes
    // the handle so extension code does not import renderer internals.
    previews: PreviewRegistry;
    // Tabs are owned by @axon/tabs-api and routed to the renderer that invoked
    // the extension command. Extensions never mutate layout state directly.
    tabs: TabsRegistry;
    // Agents are owned by @axon/agent-api; the host owns chat UI, conversations,
    // tool approvals, and provider routing.
    agents: AgentRegistry;
}

export interface AxonExtensionModule {
    activate?(
        context: ExtensionContext,
        api: AxonExtensionApi,
    ): void | Disposable | Promise<void | Disposable>;
    deactivate?(): void | Promise<void>;
}
