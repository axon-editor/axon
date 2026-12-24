/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    detectLanguageServerLanguage,
    detectMonacoLanguage,
} from "../../lib/language/detection/languageDetection";

describe("structured language detection", () => {
    it("keeps .dockerignore out of Dockerfile language tooling", () => {
        const filePath = "/workspace/.dockerignore";
        expect(detectMonacoLanguage(filePath)).toBe("gitignore");
        expect(detectLanguageServerLanguage(filePath)).toBe("gitignore");
    });

    it("treats lockfiles as plaintext for language services but keeps json for monaco", () => {
        const filePath = "/workspace/package-lock.json";
        expect(detectMonacoLanguage(filePath)).toBe("json");
        expect(detectLanguageServerLanguage(filePath)).toBe("plaintext");
    });

    it.each(["xml", "xsd", "xsl", "xslt", "dtd", "svg"])(
        "maps .%s documents to XML",
        (extension) => {
            const filePath = `/workspace/schema.${extension}`;
            expect(detectMonacoLanguage(filePath)).toBe("xml");
            expect(detectLanguageServerLanguage(filePath)).toBe("xml");
        },
    );

    it("maps Protocol Buffers files to the proto language", () => {
        const filePath = "/workspace/api/service.proto";
        expect(detectMonacoLanguage(filePath)).toBe("proto");
        expect(detectLanguageServerLanguage(filePath)).toBe("proto");
    });

    it.each([".env", ".env.example", ".env.local", "production.env"])(
        "maps %s to dotenv instead of shell",
        (fileName) => {
            const filePath = `/workspace/${fileName}`;
            expect(detectMonacoLanguage(filePath)).toBe("dotenv");
            expect(detectLanguageServerLanguage(filePath)).toBe("dotenv");
        },
    );

    it("keeps .envrc as shell because direnv files are scripts", () => {
        const filePath = "/workspace/.envrc";
        expect(detectMonacoLanguage(filePath)).toBe("shell");
        expect(detectLanguageServerLanguage(filePath)).toBe("shell");
    });

    it("highlights MDX as markdown while routing it to the MDX language server", () => {
        const filePath = "/workspace/guide.mdx";
        expect(detectMonacoLanguage(filePath)).toBe("markdown");
        expect(detectLanguageServerLanguage(filePath)).toBe("mdx");
    });

    it.each([
        ["Package.swift", "swift"],
        ["Gemfile", "ruby"],
        ["lib/task.rake", "ruby"],
        ["main.dart", "dart"],
        ["query.sql", "sql"],
        ["Cargo.toml", "toml"],
        ["main.zig", "zig"],
        ["build.zig.zon", "zig"],
        ["main.tf", "terraform"],
        ["variables.tfvars", "terraform"],
        ["tool.hcl", "hcl"],
        ["paper.tex", "latex"],
        ["references.bib", "bibtex"],
        ["Main.scala", "scala"],
        ["core.cljs", "clojure"],
        ["Main.hs", "haskell"],
        ["server.erl", "erlang"],
        ["analysis.R", "r"],
        ["profile.ps1", "powershell"],
        ["boot.asm", "asm"],
        ["Makefile", "makefile"],
        ["GNUmakefile", "makefile"],
    ])("maps %s to %s", (filePath, languageId) => {
        expect(detectMonacoLanguage(`/workspace/${filePath}`)).toBe(languageId);
        expect(detectLanguageServerLanguage(`/workspace/${filePath}`)).toBe(
            languageId,
        );
    });
});
