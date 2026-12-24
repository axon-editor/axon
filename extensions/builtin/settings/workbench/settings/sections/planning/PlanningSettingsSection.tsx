/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { AxonSettings } from "@axon-editor/shared/core/settings";
import SearchSelect, {
    type SearchSelectItem,
} from "@axon-editor/base/components/SearchSelect";
import SettingsField from "../../controls/layout/SettingsField";
import SettingsSection from "../../controls/layout/SettingsSection";
import SettingsToggle from "../../controls/inputs/SettingsToggle";

interface Props {
    draft: AxonSettings;
    onUpdatePlanning: <K extends keyof AxonSettings["planning"]>(
        key: K,
        value: AxonSettings["planning"][K],
    ) => void;
}

const SIDEBAR_ITEMS: SearchSelectItem<
    AxonSettings["planning"]["sidebarSide"]
>[] = [
    { value: "left", label: "Left sidebar" },
    { value: "right", label: "Right sidebar" },
];

export default function PlanningSettingsSection({
    draft,
    onUpdatePlanning,
}: Props) {
    return (
        <SettingsSection
            title="Planning"
            description="Keep private architecture, decisions, tasks, and notes outside the Git workspace."
            compact
        >
            <SettingsField
                rowKey="planning-enabled"
                label="Planning workspace"
                description="Enables the private Planning extension."
            >
                <SettingsToggle
                    checked={draft.planning.enabled}
                    onChange={(value) => onUpdatePlanning("enabled", value)}
                    label={draft.planning.enabled ? "Enabled" : "Disabled"}
                />
            </SettingsField>
            <SettingsField
                rowKey="planning-sidebar"
                label="Sidebar location"
                description="Choose where the Planning surface opens when selected."
            >
                <SearchSelect
                    value={draft.planning.sidebarSide}
                    items={SIDEBAR_ITEMS}
                    onChange={(value) => onUpdatePlanning("sidebarSide", value)}
                    ariaLabel="Planning sidebar location"
                />
            </SettingsField>
            <SettingsField
                rowKey="planning-agent-access"
                label="Agent access"
                description="Allow Axon Agent to use Planning tools for this workspace."
            >
                <SettingsToggle
                    checked={draft.planning.agentAccess}
                    onChange={(value) => onUpdatePlanning("agentAccess", value)}
                    label={draft.planning.agentAccess ? "Allowed" : "Blocked"}
                />
            </SettingsField>
            <SettingsField
                rowKey="planning-agent-writes"
                label="Confirm Agent changes"
                description="Ask before the Agent creates or updates private Planning documents."
            >
                <SettingsToggle
                    checked={draft.planning.confirmAgentWrites}
                    onChange={(value) =>
                        onUpdatePlanning("confirmAgentWrites", value)
                    }
                    label={
                        draft.planning.confirmAgentWrites
                            ? "Always ask"
                            : "Allow"
                    }
                />
            </SettingsField>
        </SettingsSection>
    );
}
