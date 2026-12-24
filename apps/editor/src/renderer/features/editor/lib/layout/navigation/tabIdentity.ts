/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    getHtmlPreviewFilePath,
    isHtmlPreviewTabPath,
} from "@axon-builtin-html-preview/lib/htmlPreviewTabs";
import {
    getMarkdownPreviewFilePath,
    isMarkdownPreviewTabPath,
} from "@axon-builtin-markdown/lib/markdownPreviewTabs";
import { isProblemsTabPath } from "@axon-builtin-problems/lib/problemsTab";
import {
    getGitCommitDiffTabData,
    isGitCommitDiffTabPath,
    isGitGraphTabPath,
} from "@axon-builtin-git/git/lib/gitGraphTab";
import { isWelcomeTabPath } from "@axon-editor/renderer/features/onboarding/lib/welcomeTab";
import {
    getCodeSnapshotSource,
    isCodeSnapshotTabPath,
} from "@axon-builtin-code-snapshot/lib/codeSnapshotTabs";
import { isSettingsTabPath } from "@axon-builtin-settings/settings/lib/ui/settingsTab";
import { isPlanningBoardTabPath } from "@axon-builtin-planning/boardTab/model/isPlanningBoardTabPath";
import {
    getExtensionWebviewExtensionId,
    getExtensionWebviewTabLabel,
    isExtensionWebviewTabPath,
} from "@axon-editor/workbench/contrib/extensions/webview/lib/extensionWebviewTabs";
import {
    getExtensionPreviewTitle,
    isExtensionPreviewTabPath,
} from "@axon-editor/workbench/contrib/extensions/preview/model/previewTab";

export function getTabFilePath(tabPath: string) {
    if (isHtmlPreviewTabPath(tabPath)) return getHtmlPreviewFilePath(tabPath);
    if (isMarkdownPreviewTabPath(tabPath))
        return getMarkdownPreviewFilePath(tabPath);
    return tabPath;
}

export function getTabDisplayName(tabPath: string) {
    if (isWelcomeTabPath(tabPath)) return "Welcome to Axon";
    if (isProblemsTabPath(tabPath)) return "Problems";
    if (isGitGraphTabPath(tabPath)) return "Git Graph";
    if (isGitCommitDiffTabPath(tabPath)) {
        const data = getGitCommitDiffTabData(tabPath);
        const fileName = data?.file.path.split(/[\\/]/).pop();
        return fileName
            ? `${fileName} (${data?.commit.shortHash ?? "Git"})`
            : "Git comparison";
    }
    if (isCodeSnapshotTabPath(tabPath)) return "Code Snapshot";
    if (isSettingsTabPath(tabPath)) return "Settings";
    if (isPlanningBoardTabPath(tabPath)) return "Planning Board";
    if (isExtensionPreviewTabPath(tabPath)) {
        // The title is encoded in the virtual tab path, so the tab bar can label a
        // host preview without asking the in-memory preview store for its payload.
        return getExtensionPreviewTitle(tabPath);
    }
    if (isExtensionWebviewTabPath(tabPath))
        return getExtensionWebviewTabLabel(tabPath);

    const filePath = getTabFilePath(tabPath);
    const name = filePath.split("/").pop() ?? filePath;

    if (isHtmlPreviewTabPath(tabPath) || isMarkdownPreviewTabPath(tabPath)) {
        return `${name} preview`;
    }

    return name;
}

export function getTabTooltipLabel(tabPath: string) {
    if (isWelcomeTabPath(tabPath)) return "Welcome to Axon";
    if (isProblemsTabPath(tabPath)) return "Problems";
    if (isGitGraphTabPath(tabPath)) return "Repository commit graph";
    if (isGitCommitDiffTabPath(tabPath)) {
        const data = getGitCommitDiffTabData(tabPath);
        return data
            ? `${data.file.path} at ${data.commit.shortHash}`
            : "Git commit comparison";
    }
    if (isCodeSnapshotTabPath(tabPath)) {
        const source = getCodeSnapshotSource(tabPath);
        return source ? `Code snapshot: ${source.filePath}` : "Code snapshot";
    }
    if (isSettingsTabPath(tabPath)) {
        return "Workspace and application preferences";
    }
    if (isPlanningBoardTabPath(tabPath)) {
        return "Planning board for this workspace";
    }
    if (isExtensionPreviewTabPath(tabPath)) {
        // Tooltips identify the host preview surface so it is not mistaken for a
        // raw workspace file with the same title.
        return `Extension preview: ${getExtensionPreviewTitle(tabPath)}`;
    }
    if (isExtensionWebviewTabPath(tabPath)) {
        return `Extension view: ${
            getExtensionWebviewExtensionId(tabPath) ?? tabPath
        }`;
    }

    const filePath = getTabFilePath(tabPath);
    if (isHtmlPreviewTabPath(tabPath)) return `HTML preview: ${filePath}`;
    if (isMarkdownPreviewTabPath(tabPath))
        return `Markdown preview: ${filePath}`;
    return filePath;
}

export function isVirtualTabPath(tabPath: string) {
    return (
        isWelcomeTabPath(tabPath) ||
        isProblemsTabPath(tabPath) ||
        isGitGraphTabPath(tabPath) ||
        isGitCommitDiffTabPath(tabPath) ||
        isCodeSnapshotTabPath(tabPath) ||
        isSettingsTabPath(tabPath) ||
        isPlanningBoardTabPath(tabPath) ||
        isHtmlPreviewTabPath(tabPath) ||
        isMarkdownPreviewTabPath(tabPath) ||
        isExtensionPreviewTabPath(tabPath) ||
        isExtensionWebviewTabPath(tabPath)
    );
}

// Preview tabs are still backed by a workspace file, but the remaining virtual
// tabs are generated views. Passing their URI to the file APIs fails the
// workspace path guard, so commands that need a file have to resolve through
// here instead of trusting the active tab path.
export function getFileBackedTabPath(tabPath: string | null) {
    if (!tabPath) return null;
    if (isHtmlPreviewTabPath(tabPath) || isMarkdownPreviewTabPath(tabPath)) {
        return getTabFilePath(tabPath);
    }
    return isVirtualTabPath(tabPath) ? null : tabPath;
}
