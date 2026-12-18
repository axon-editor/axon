// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package agentcli

import "github.com/GordenArcher/axon-core/internal/agentcli/editoropen"

// openInEditor implements the shortest terminal workflow: `axon .`.
// The platform launch details live in editoropen so the CLI tool that opens a
// PDF in Axon uses the same handoff path.
func openInEditor(targetPath string) error {
	return editoropen.OpenFolder(targetPath)
}
