/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type AiUsageInfo } from "@axon-editor/shared/ai/ai";
import { formatAgentUsage } from "../model/formatAgentUsage";

interface Props {
    usage: AiUsageInfo | null;
}

const AgentUsageBar = ({ usage }: Props) => {
    if (!usage) return null;
    const label = formatAgentUsage(usage);
    if (!label) return null;

    return (
        <div className="flex shrink-0 justify-end border-t border-[var(--axon-panel-border)] px-3.5 py-1 text-[10px] leading-4 text-[var(--axon-editor-foreground)] opacity-55">
            <span className="truncate">{label}</span>
        </div>
    );
};

export default AgentUsageBar;
