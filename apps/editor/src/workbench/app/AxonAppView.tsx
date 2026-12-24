/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as React from "react";
import { resolveTerminalWorkbenchContribution } from "@axon-builtin-terminal/lib/contribution";
import { resolveAgentWorkbenchContribution } from "@axon-builtin-agent/lib/contribution";
import { resolveSearchWorkbenchContribution } from "@axon-builtin-search/lib/contribution";
import { resolveGitWorkbenchContribution } from "@axon-builtin-git/lib/contribution";
import { resolveTestingWorkbenchContribution } from "@axon-builtin-testing/lib/contribution";
import { resolveTasksWorkbenchContribution } from "@axon-builtin-tasks/lib/contribution";
import { resolveLanguageToolsWorkbenchContribution } from "@axon-builtin-language-tools/lib/contribution";
import { resolveSpotifyWorkbenchContribution } from "@axon-builtin-spotify/lib/contribution";
import { getEnabledExtensionThemes } from "../../shared/extensions/extensions";
import AxonWorkbenchLayout from "./components/layout/AxonWorkbenchLayout";
import { WorkspaceRenderBoundary } from "./components/boundaries/WorkspaceRenderBoundary";
import type { AxonAppViewProps } from "./AxonApp";

export type AxonWorkbenchLayoutProps = AxonAppViewProps & {
    agentSidebarWidth: number;
    agentContribution: ReturnType<typeof resolveAgentWorkbenchContribution>;
    gitContribution: ReturnType<typeof resolveGitWorkbenchContribution>;
    languageToolsContribution: ReturnType<
        typeof resolveLanguageToolsWorkbenchContribution
    >;
    searchContribution: ReturnType<typeof resolveSearchWorkbenchContribution>;
    setAgentSidebarWidth: React.Dispatch<React.SetStateAction<number>>;
    spotifyContribution: ReturnType<typeof resolveSpotifyWorkbenchContribution>;
    tasksContribution: ReturnType<typeof resolveTasksWorkbenchContribution>;
    terminalContribution: ReturnType<
        typeof resolveTerminalWorkbenchContribution
    >;
    testingContribution: ReturnType<typeof resolveTestingWorkbenchContribution>;
    welcomeThemeItems: Array<{
        id: string;
        label: string;
        source: string;
    }>;
    visible?: boolean;
};

export function AxonAppView(props: AxonAppViewProps) {
    const { extensionState } = props;
    const welcomeThemeItems = React.useMemo(
        () =>
            getEnabledExtensionThemes({
                extensions: (extensionState?.extensions ?? []).filter(
                    (extension) => extension.source === "internal",
                ),
            })
                .slice(0, 12)
                .map((theme) => ({
                    id: theme.id,
                    label: theme.label,
                    source: theme.extensionName,
                })),
        [extensionState],
    );
    const [agentSidebarWidth, setAgentSidebarWidth] = React.useState(460);
    const terminalContribution = React.useMemo(
        () => resolveTerminalWorkbenchContribution(extensionState),
        [extensionState],
    );
    const agentContribution = React.useMemo(
        () => resolveAgentWorkbenchContribution(extensionState),
        [extensionState],
    );
    const searchContribution = React.useMemo(
        () => resolveSearchWorkbenchContribution(extensionState),
        [extensionState],
    );
    const gitContribution = React.useMemo(
        () => resolveGitWorkbenchContribution(extensionState),
        [extensionState],
    );
    const testingContribution = React.useMemo(
        () => resolveTestingWorkbenchContribution(extensionState),
        [extensionState],
    );
    const tasksContribution = React.useMemo(
        () => resolveTasksWorkbenchContribution(extensionState),
        [extensionState],
    );
    const languageToolsContribution = React.useMemo(
        () => resolveLanguageToolsWorkbenchContribution(extensionState),
        [extensionState],
    );
    const spotifyContribution = React.useMemo(
        () => resolveSpotifyWorkbenchContribution(extensionState),
        [extensionState],
    );

    return (
        <WorkspaceRenderBoundary workspacePath={props.folderPath}>
            <AxonWorkbenchLayout
                {...props}
                agentSidebarWidth={agentSidebarWidth}
                agentContribution={agentContribution}
                gitContribution={gitContribution}
                languageToolsContribution={languageToolsContribution}
                searchContribution={searchContribution}
                setAgentSidebarWidth={setAgentSidebarWidth}
                spotifyContribution={spotifyContribution}
                tasksContribution={tasksContribution}
                terminalContribution={terminalContribution}
                testingContribution={testingContribution}
                welcomeThemeItems={welcomeThemeItems}
            />
        </WorkspaceRenderBoundary>
    );
}
