/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useState } from "react";
import { type AgentQuestionState } from "../../../../lib/conversation";

interface Props {
    question: AgentQuestionState;
    onAnswer: (question: AgentQuestionState, answers: string[][]) => void;
    onReject: (question: AgentQuestionState) => void;
}

export default function AgentQuestionCard({
    question,
    onAnswer,
    onReject,
}: Props) {
    const [answers, setAnswers] = useState<string[][]>(() =>
        question.questions.map(() => []),
    );
    const [customAnswers, setCustomAnswers] = useState<string[]>(() =>
        question.questions.map(() => ""),
    );
    const pending = question.status === "pending";

    const toggleOption = (index: number, label: string, multiple: boolean) => {
        setAnswers((current) =>
            current.map((selected, questionIndex) => {
                if (questionIndex !== index) return selected;
                if (!multiple) return [label];
                return selected.includes(label)
                    ? selected.filter((item) => item !== label)
                    : [...selected, label];
            }),
        );
    };

    const submit = () => {
        const nextAnswers = answers.map((selected, index) => {
            const custom = customAnswers[index]?.trim();
            return custom ? [...selected, custom] : selected;
        });
        onAnswer(question, nextAnswers);
    };

    return (
        <div className="my-2 rounded-lg border border-[var(--axon-syntax-function)]/35 bg-[var(--axon-panel-background)] p-3">
            {question.questions.map((item, index) => (
                <div
                    key={`${question.requestId}-${index}`}
                    className="mb-3 last:mb-0"
                >
                    {item.header && (
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--axon-syntax-function)]">
                            {item.header}
                        </div>
                    )}
                    <div className="text-[12px] text-[var(--axon-editor-foreground)]">
                        {item.question}
                    </div>
                    {pending && item.options && item.options.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {item.options.map((option) => {
                                const selected = answers[index]?.includes(
                                    option.label,
                                );
                                return (
                                    <button
                                        key={option.label}
                                        type="button"
                                        title={option.description}
                                        onClick={() =>
                                            toggleOption(
                                                index,
                                                option.label,
                                                Boolean(item.multiple),
                                            )
                                        }
                                        className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${selected ? "border-[var(--axon-syntax-function)] bg-[var(--axon-syntax-function)]/15" : "border-[var(--axon-panel-border)] hover:border-[var(--axon-syntax-function)]/50"}`}
                                    >
                                        {option.label}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    {pending && (item.custom ?? true) && (
                        <input
                            value={customAnswers[index] ?? ""}
                            onChange={(event) =>
                                setCustomAnswers((current) =>
                                    current.map((value, answerIndex) =>
                                        answerIndex === index
                                            ? event.target.value
                                            : value,
                                    ),
                                )
                            }
                            placeholder="Type your answer"
                            className="mt-2 w-full rounded-md border border-[var(--axon-panel-border)] bg-transparent px-2 py-1 text-[11px] outline-none focus:border-[var(--axon-syntax-function)]/60"
                        />
                    )}
                </div>
            ))}
            {pending && (
                <div className="mt-3 flex justify-end gap-1.5">
                    <button
                        type="button"
                        onClick={() => onReject(question)}
                        className="rounded-md px-2 py-1 text-[11px] opacity-60 hover:opacity-100"
                    >
                        Skip
                    </button>
                    <button
                        type="button"
                        onClick={submit}
                        className="rounded-md bg-[var(--axon-syntax-function)]/15 px-2 py-1 text-[11px] text-[var(--axon-syntax-function)] hover:bg-[var(--axon-syntax-function)]/25"
                    >
                        Continue
                    </button>
                </div>
            )}
        </div>
    );
}
