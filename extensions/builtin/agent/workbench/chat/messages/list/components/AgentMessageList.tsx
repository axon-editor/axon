/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { memo, useCallback, useState } from "react";
import { type AiEditFileProposal } from "@axon-editor/shared/ai/ai";
import {
    type AgentMessage,
    type AgentToolCallState,
    type AgentQuestionState,
} from "../../../../lib/conversation";
import AssistantMessage from "../../assistant/components/AssistantMessage";
import MessageContextMenu from "../../context-menu/components/MessageContextMenu";
import UserMessage from "../../user/components/UserMessage";

interface Props {
    copiedId: number | null;
    messages: AgentMessage[];
    onApplyEdit: (file: AiEditFileProposal) => void;
    onCopied: (messageId: number) => void;
    onOpenLink?: (href: string) => void;
    onOpenFile?: (path: string) => void;
    onRetry?: (messageId: number) => void;
    onEdit?: (messageId: number, content: string) => void;
    onRunTool?: (messageId: number, tool: AgentToolCallState) => void;
    onAllowTool?: (messageId: number, tool: AgentToolCallState) => void;
    onSkipTool?: (messageId: number, tool: AgentToolCallState) => void;
    onAnswerQuestion?: (
        question: AgentQuestionState,
        answers: string[][],
    ) => void;
    onRejectQuestion?: (question: AgentQuestionState) => void;
    streaming?: boolean;
}

function AgentMessageList(props: Props) {
    const [contextMenu, setContextMenu] = useState<{
        x: number;
        y: number;
        message: AgentMessage;
    } | null>(null);

    const handleCopyContent = useCallback((content: string) => {
        void window.axon.copyText(content);
    }, []);

    const lastMessage = props.messages[props.messages.length - 1];
    const streamingMessageId =
        props.streaming && lastMessage?.role === "assistant"
            ? lastMessage.id
            : null;

    const handleContextMenu = useCallback(
        (event: React.MouseEvent, message: AgentMessage) => {
            event.preventDefault();
            setContextMenu({ x: event.clientX, y: event.clientY, message });
        },
        [],
    );

    const handleListContextMenu = useCallback(
        (event: React.MouseEvent) => {
            const target = event.target as HTMLElement;
            const messageEl = target.closest("[data-message-id]");
            if (!messageEl) return;
            const messageId = Number(messageEl.getAttribute("data-message-id"));
            const message = props.messages.find(
                (item) => item.id === messageId,
            );
            if (message) handleContextMenu(event, message);
        },
        [handleContextMenu, props.messages],
    );

    return (
        <div className="space-y-5" onContextMenu={handleListContextMenu}>
            {props.messages.map((message) =>
                message.role === "user" ? (
                    <UserMessage
                        key={message.id}
                        content={message.content}
                        messageId={message.id}
                        copiedId={props.copiedId}
                        onCopied={props.onCopied}
                    />
                ) : (
                    <AssistantMessage
                        key={message.id}
                        content={message.content || null}
                        editProposal={message.result?.editProposal}
                        messageId={message.id}
                        copiedId={props.copiedId}
                        toolCalls={message.toolCalls}
                        activity={message.activity}
                        timeline={message.timeline}
                        reveal={message.reveal}
                        streaming={message.id === streamingMessageId}
                        onApplyEdit={props.onApplyEdit}
                        onCopied={props.onCopied}
                        onCopyContent={handleCopyContent}
                        onOpenLink={props.onOpenLink}
                        onOpenFile={props.onOpenFile}
                        onRunTool={props.onRunTool}
                        onAllowTool={props.onAllowTool}
                        onSkipTool={props.onSkipTool}
                        onAnswerQuestion={props.onAnswerQuestion}
                        onRejectQuestion={props.onRejectQuestion}
                    />
                ),
            )}

            {contextMenu && (
                <MessageContextMenu
                    x={contextMenu.x}
                    y={contextMenu.y}
                    onClose={() => setContextMenu(null)}
                    onCopy={() =>
                        handleCopyContent(contextMenu.message.content)
                    }
                    onRetry={
                        contextMenu.message.role === "assistant" &&
                        props.onRetry
                            ? () => props.onRetry!(contextMenu.message.id)
                            : undefined
                    }
                    onEdit={
                        contextMenu.message.role === "user" && props.onEdit
                            ? () =>
                                  props.onEdit!(
                                      contextMenu.message.id,
                                      contextMenu.message.content,
                                  )
                            : undefined
                    }
                    canEdit={contextMenu.message.role === "user"}
                />
            )}
        </div>
    );
}

export default memo(AgentMessageList);
