/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import { runAgentUiTool } from "./agentToolActions";

function deps() {
    return {
        folderPath: "/workspace",
        openFile: vi.fn(),
        closeFile: vi.fn(() => true),
        runCommand: vi.fn(),
    };
}

describe("runAgentUiTool", () => {
    it("approves a workspace-relative write without touching the filesystem", async () => {
        const tools = deps();

        const result = await runAgentUiTool(tools, "write_file", {
            path: "me.txt",
            content: "this is gorden",
        });

        expect(result).toEqual({ ok: true, message: "/workspace/me.txt" });
    });

    it("rejects write_file without a path", async () => {
        const tools = deps();

        const result = await runAgentUiTool(tools, "write_file", {
            content: "this is gorden",
        });

        expect(result.ok).toBe(false);
    });

    it("rejects write_file without content", async () => {
        const tools = deps();

        const result = await runAgentUiTool(tools, "write_file", {
            path: "me.txt",
        });

        expect(result).toEqual({
            ok: false,
            message: "No file content was provided.",
        });
    });

    it("approves a planning board write without executing it in the renderer", async () => {
        const tools = deps();

        const result = await runAgentUiTool(tools, "planning_board_create", {
            kind: "sticky",
            text: "Remember this",
        });

        expect(result).toEqual({ ok: true, message: "Approved" });
        expect(tools.openFile).not.toHaveBeenCalled();
        expect(tools.runCommand).not.toHaveBeenCalled();
    });

    it("approves a folder creation without touching the filesystem", async () => {
        const tools = deps();

        const result = await runAgentUiTool(tools, "create_directory", {
            path: "src/components",
        });

        expect(result).toEqual({
            ok: true,
            message: "/workspace/src/components",
        });
    });

    it("opens a PDF through the built-in viewer", async () => {
        const tools = deps();

        const result = await runAgentUiTool(tools, "open_pdf", {
            path: "docs/spec.pdf",
        });

        expect(result).toEqual({
            ok: true,
            message: "/workspace/docs/spec.pdf",
        });
        expect(tools.openFile).toHaveBeenCalledExactlyOnceWith(
            "/workspace/docs/spec.pdf",
        );
    });

    it("rejects open_pdf for non-PDF files and missing paths", async () => {
        const tools = deps();

        const nonPdf = await runAgentUiTool(tools, "open_pdf", {
            path: "docs/spec.txt",
        });
        expect(nonPdf.ok).toBe(false);
        expect(tools.openFile).not.toHaveBeenCalled();

        const missingPath = await runAgentUiTool(tools, "open_pdf", {});
        expect(missingPath).toEqual({
            ok: false,
            message: "No PDF path was provided.",
        });
    });

    it("rejects create_directory without a path", async () => {
        const tools = deps();

        const result = await runAgentUiTool(tools, "create_directory", {});

        expect(result).toEqual({
            ok: false,
            message: "No folder path was provided.",
        });
    });

    it("approves a shell command without running it", async () => {
        const tools = deps();

        const result = await runAgentUiTool(tools, "run_command", {
            command: "npm test",
            description: "Run the test suite to verify the changes.",
        });

        expect(result).toEqual({ ok: true, message: "npm test" });
    });

    it("rejects run_command without a command", async () => {
        const tools = deps();

        const result = await runAgentUiTool(tools, "run_command", {
            command: "   ",
            description: "Run the test suite to verify the changes.",
        });

        expect(result).toEqual({
            ok: false,
            message: "No command was provided.",
        });
    });

    it("rejects run_command without a description", async () => {
        const tools = deps();

        const result = await runAgentUiTool(tools, "run_command", {
            command: "npm test",
        });

        expect(result).toEqual({
            ok: false,
            message: "No command description was provided.",
        });
    });
});
