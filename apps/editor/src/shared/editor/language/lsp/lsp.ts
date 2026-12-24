/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export const LANGUAGE_SERVER_IDS = [
    "typescript",
    "cpp",
    "go",
    "rust",
    "python",
    "java",
    "csharp",
    "kotlin",
    "php",
    "lua",
    "docker",
    "tailwind",
    "html",
    "css",
    "json",
    "yaml",
    "bash",
    "svelte",
    "vue",
    "astro",
    "graphql",
    "mdx",
    "prisma",
    "proto",
    "xml",
    "swift",
    "ruby",
    "dart",
    "sql",
    "toml",
    "zig",
    "terraform",
    "latex",
    "scala",
    "clojure",
    "haskell",
    "erlang",
    "r",
    "powershell",
    "asm",
    "makefile",
] as const;

export type LanguageServerId = (typeof LANGUAGE_SERVER_IDS)[number];

// The renderer registers Monaco providers only for languages a project server
// can attach to, and the main process resolves the server id from this same
// table. Keeping it in shared code is what makes an installed server such as
// Swift reachable for hover, completion, and navigation instead of only showing
// up as installed in Language Tools.
export const LANGUAGE_SERVER_BY_MONACO_LANGUAGE_ID = {
    c: "cpp",
    clojure: "clojure",
    cpp: "cpp",
    csharp: "csharp",
    css: "css",
    dart: "dart",
    dockerfile: "docker",
    erlang: "erlang",
    go: "go",
    haskell: "haskell",
    hcl: "terraform",
    html: "html",
    astro: "astro",
    java: "java",
    javascript: "typescript",
    javascriptreact: "typescript",
    json: "json",
    jsonc: "json",
    kotlin: "kotlin",
    latex: "latex",
    bibtex: "latex",
    less: "css",
    lua: "lua",
    makefile: "makefile",
    mdx: "mdx",
    php: "php",
    powershell: "powershell",
    proto: "proto",
    python: "python",
    r: "r",
    ruby: "ruby",
    rust: "rust",
    scala: "scala",
    scss: "css",
    shell: "bash",
    sql: "sql",
    swift: "swift",
    terraform: "terraform",
    toml: "toml",
    typescript: "typescript",
    typescriptreact: "typescript",
    xml: "xml",
    yaml: "yaml",
    zig: "zig",
    asm: "asm",
} as const satisfies Record<string, LanguageServerId>;

export type LanguageServerMonacoLanguageId =
    keyof typeof LANGUAGE_SERVER_BY_MONACO_LANGUAGE_ID;

export const LANGUAGE_SERVER_MONACO_LANGUAGE_IDS = Object.keys(
    LANGUAGE_SERVER_BY_MONACO_LANGUAGE_ID,
) as LanguageServerMonacoLanguageId[];

export interface LanguageServerStatus {
    id: LanguageServerId;
    label: string;
    languages: string[];
    status: "starting" | "running" | "available" | "missing" | "failed";
    available: boolean;
    relevant: boolean;
    running: boolean;
    startable: boolean;
    bundled: boolean;
    command: string;
    detail: string;
    installHint: string;
    runtimeHint?: string;
    runtimeRequirement?: string;
    lastError?: string;
}

export interface LanguageServerLifecycleResult {
    ok: boolean;
    message: string;
    servers: LanguageServerStatus[];
}

export interface PythonWorkspaceEnvironmentStatus {
    pythonDetected: boolean;
    virtualEnvPath: string;
    interpreterPath: string;
}

export interface LanguageServerStartForFileRequest {
    folderPath: string;
    languageId: string;
}

export interface LanguageServerDocumentSyncRequest {
    folderPath: string;
    filePath: string;
    languageId: string;
    content: string;
}

export const LANGUAGE_SERVER_SEMANTIC_TOKEN_TYPES = [
    "namespace",
    "type",
    "typeAlias",
    "builtinType",
    "class",
    "enum",
    "interface",
    "struct",
    "trait",
    "union",
    "typeParameter",
    "parameter",
    "variable",
    "property",
    "enumMember",
    "event",
    "function",
    "method",
    "constructor",
    "macro",
    "keyword",
    "selfKeyword",
    "modifier",
    "comment",
    "string",
    "number",
    "regexp",
    "operator",
    "decorator",
    "tag",
    "attribute",
    "label",
    "lifetime",
    "formatSpecifier",
    "unresolvedReference",
    "text",
] as const;

export const LANGUAGE_SERVER_SEMANTIC_TOKEN_MODIFIERS = [
    "declaration",
    "definition",
    "readonly",
    "static",
    "deprecated",
    "abstract",
    "async",
    "modification",
    "documentation",
    "defaultLibrary",
    "local",
    "import",
    "mutable",
    "builtin",
    "callable",
    "constant",
    "controlFlow",
    "library",
    "public",
    "unsafe",
    "reference",
    "trait",
    "attribute",
    "consuming",
    "crateRoot",
    "injected",
] as const;

export interface LanguageServerSemanticTokensLegend {
    tokenTypes: string[];
    tokenModifiers: string[];
}

export interface LanguageServerSemanticTokensProvider {
    legend: LanguageServerSemanticTokensLegend;
    full: boolean;
    range: boolean;
}

export interface LanguageServerDiagnosticProvider {
    identifier?: string;
    interFileDependencies: boolean;
    workspaceDiagnostics: boolean;
}

export interface LanguageServerDiagnosticsRefreshResult {
    ok: boolean;
    message: string;
    serverIds: LanguageServerId[];
}

export interface LanguageServerSemanticTokensRequest
    extends LanguageServerDocumentSyncRequest {}

export interface LanguageServerSemanticTokensResult {
    ok: boolean;
    message?: string;
    serverId?: LanguageServerId;
    legend: LanguageServerSemanticTokensLegend;
    data: number[];
    resultId?: string;
}

export interface LanguageServerCompletionRequest
    extends LanguageServerDocumentSyncRequest {
    line: number;
    column: number;
    triggerCharacter?: string;
}

export interface LanguageServerTextPosition {
    line: number;
    character: number;
}

export interface LanguageServerTextRange {
    start: LanguageServerTextPosition;
    end: LanguageServerTextPosition;
}

export interface LanguageServerTextEdit {
    range: LanguageServerTextRange;
    newText: string;
}

export interface LanguageServerCompletionItem {
    label: string;
    data?: unknown;
    kind?: number;
    detail?: string;
    documentation?: string;
    insertText?: string;
    insertTextFormat?: number;
    filterText?: string;
    sortText?: string;
    commitCharacters?: string[];
    preselect?: boolean;
    textEdit?: LanguageServerTextEdit;
    additionalTextEdits?: LanguageServerTextEdit[];
}

export interface LanguageServerCompletionResult {
    ok: boolean;
    message?: string;
    items: LanguageServerCompletionItem[];
}

export interface LanguageServerCompletionResolveRequest {
    folderPath: string;
    languageId: string;
    item: LanguageServerCompletionItem;
}

export interface LanguageServerLocation {
    filePath: string;
    range: LanguageServerTextRange;
}

export interface LanguageServerHoverRequest
    extends LanguageServerDocumentSyncRequest {
    line: number;
    column: number;
}

export interface LanguageServerHoverResult {
    ok: boolean;
    message?: string;
    contents: string[];
    range?: LanguageServerTextRange;
}

export interface LanguageServerDefinitionRequest
    extends LanguageServerDocumentSyncRequest {
    line: number;
    column: number;
}

export interface LanguageServerDefinitionResult {
    ok: boolean;
    message?: string;
    locations: LanguageServerLocation[];
}

export interface LanguageServerReferencesRequest
    extends LanguageServerDocumentSyncRequest {
    line: number;
    column: number;
    includeDeclaration?: boolean;
}

export interface LanguageServerReferencesResult {
    ok: boolean;
    message?: string;
    locations: LanguageServerLocation[];
}

export interface LanguageServerRenameRequest
    extends LanguageServerDocumentSyncRequest {
    line: number;
    column: number;
    newName: string;
}

export interface LanguageServerRenameResult {
    ok: boolean;
    message?: string;
    edits: Record<string, LanguageServerTextEdit[]>;
}

export interface LanguageServerFormatRequest
    extends LanguageServerDocumentSyncRequest {
    tabSize: number;
    insertSpaces: boolean;
}

export interface LanguageServerFormatResult {
    ok: boolean;
    message?: string;
    edits: LanguageServerTextEdit[];
}

export interface LanguageServerSignatureHelpRequest
    extends LanguageServerDocumentSyncRequest {
    line: number;
    column: number;
    triggerCharacter?: string;
}

export interface LanguageServerSignatureParameter {
    label: string;
    documentation?: string;
}

export interface LanguageServerSignature {
    label: string;
    documentation?: string;
    parameters: LanguageServerSignatureParameter[];
    activeParameter?: number;
}

export interface LanguageServerSignatureHelpResult {
    ok: boolean;
    message?: string;
    signatures: LanguageServerSignature[];
    activeSignature?: number;
    activeParameter?: number;
}

export interface LanguageServerCodeActionRequest
    extends LanguageServerDocumentSyncRequest {
    range: LanguageServerTextRange;
    diagnostics?: LanguageServerCodeActionDiagnostic[];
}

export interface LanguageServerCodeActionDiagnostic {
    range: LanguageServerTextRange;
    severity?: number;
    code?: string | number;
    source?: string;
    message: string;
}

export interface LanguageServerCodeAction {
    title: string;
    kind?: string;
    command?: LanguageServerCommand;
    edits: Record<string, LanguageServerTextEdit[]>;
}

export interface LanguageServerCommand {
    title?: string;
    command: string;
    arguments?: unknown[];
}

export interface LanguageServerCodeActionResult {
    ok: boolean;
    message?: string;
    actions: LanguageServerCodeAction[];
}

export interface LanguageServerExecuteCommandRequest {
    folderPath: string;
    languageId: string;
    command: string;
    arguments?: unknown[];
}

export interface LanguageServerExecuteCommandResult {
    ok: boolean;
    message?: string;
    edits: Record<string, LanguageServerTextEdit[]>;
}
