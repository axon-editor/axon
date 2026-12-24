/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface FakeModel {
    content: string;
    disposed: boolean;
    language: string;
    dispose: () => void;
    getLanguageId: () => string;
    getLineCount: () => number;
    getValue: () => string;
    getValueLength: () => number;
    isDisposed: () => boolean;
    setValue: (content: string) => void;
}

const { modelsByUri } = vi.hoisted(() => ({
    modelsByUri: new Map<string, FakeModel>(),
}));

vi.mock("monaco-editor", () => ({
    Uri: {
        file: (filePath: string) => ({
            toString: () => `file://${filePath}`,
        }),
    },
    editor: {
        createModel: (
            content: string,
            language: string,
            uri: { toString: () => string },
        ) => {
            const key = uri.toString();
            const model: FakeModel = {
                content,
                disposed: false,
                language,
                dispose() {
                    this.disposed = true;
                    modelsByUri.delete(key);
                },
                getLanguageId() {
                    return this.language;
                },
                getLineCount() {
                    return this.content.split("\n").length;
                },
                getValue() {
                    return this.content;
                },
                getValueLength() {
                    return this.content.length;
                },
                isDisposed() {
                    return this.disposed;
                },
                setValue(nextContent: string) {
                    this.content = nextContent;
                },
            };
            modelsByUri.set(key, model);
            return model;
        },
        getModel: (uri: { toString: () => string }) =>
            modelsByUri.get(uri.toString()),
        setModelLanguage: (model: FakeModel, language: string) => {
            model.language = language;
        },
    },
}));

vi.mock("../../lib/language/registration/react/monacoReactLanguages", () => ({
    registerMonacoReactLanguages: vi.fn(),
}));
vi.mock(
    "../../lib/language/registration/structured/monacoStructuredLanguages",
    () => ({
        registerMonacoStructuredLanguages: vi.fn(),
    }),
);
vi.mock(
    "../../lib/language/registration/additional/monacoAdditionalLanguages",
    () => ({
        registerMonacoAdditionalLanguages: vi.fn(),
    }),
);
vi.mock("../../lib/language/registration/dotenv/monacoDotenvLanguage", () => ({
    registerMonacoDotenvLanguage: vi.fn(),
}));
vi.mock(
    "../../lib/language/registration/largeDocument/monacoLargeDocumentLanguages",
    () => ({
        LARGE_DOCUMENT_LANGUAGE_ID: "axon-large-document",
        registerMonacoLargeDocumentLanguages: vi.fn(),
    }),
);

import {
    acquireExistingModel,
    acquireModel,
    getModel,
    markModelDirty,
    releaseModel,
} from "../../lib/buffer/loading/monacoModels";

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
});

describe("Axon Buffer Engine model lifecycle", () => {
    it("retains and synchronously reacquires a clean closed buffer", () => {
        const filePath = "/workspace/reopen.ts";
        const first = acquireModel(filePath, "export const value = 1;\n");
        releaseModel(filePath);

        expect(getModel(filePath)).toBe(first);
        expect(acquireExistingModel(filePath)).toBe(first);
        releaseModel(filePath);
    });

    it("disposes an unreferenced dirty buffer after the split-race delay", () => {
        const filePath = "/workspace/discarded.ts";
        const model = acquireModel(
            filePath,
            "const dirty = true;\n",
        ) as unknown as FakeModel;
        markModelDirty(filePath, true);
        releaseModel(filePath);

        vi.advanceTimersByTime(499);
        expect(model.disposed).toBe(false);
        vi.advanceTimersByTime(1);
        expect(model.disposed).toBe(true);
        expect(getModel(filePath)).toBeUndefined();
    });

    it("never disposes a shared model while another pane references it", () => {
        const filePath = "/workspace/split.ts";
        const first = acquireModel(
            filePath,
            "const split = true;\n",
        ) as unknown as FakeModel;
        const second = acquireModel(filePath, "ignored disk content");
        markModelDirty(filePath, true);

        releaseModel(filePath);
        vi.advanceTimersByTime(500);
        expect(second).toBe(first);
        expect(first.disposed).toBe(false);

        releaseModel(filePath);
        vi.advanceTimersByTime(500);
        expect(first.disposed).toBe(true);
    });

    it("routes a lockfile to the plain large-document language on acquire", () => {
        const filePath = "/workspace/package-lock.json";
        const lockContent =
            '{\n  "name": "axon",\n  "lockfileVersion": 3,\n  "packages": {}\n}\n';
        const model = acquireModel(
            filePath,
            lockContent,
        ) as unknown as FakeModel;
        expect(model.language).toBe("axon-large-document");
        releaseModel(filePath);
    });

    it("keeps a medium document on its detected language in the reduced tier", () => {
        const filePath = "/workspace/reduced.ts";
        // ~300KB with ~3k lines: crosses the reduced character threshold
        // (256KB) but stays under the hard tier (2MB / 20k lines) and keeps
        // every line well under the unsafe tokenization length.
        const line = `${"x".repeat(80)}\n`;
        let content = "export const x = 1;\n";
        while (content.length < 300 * 1024) {
            content += line;
        }
        const model = acquireModel(filePath, content) as unknown as FakeModel;
        expect(model.language).toBe("typescript");
        releaseModel(filePath);
    });

    it("drops hard-tier content to the plain language", () => {
        const filePath = "/workspace/huge.json";
        const content = "x".repeat(2 * 1024 * 1024);
        const model = acquireModel(filePath, content) as unknown as FakeModel;
        expect(model.language).toBe("axon-large-document");
        releaseModel(filePath);
    });
});
