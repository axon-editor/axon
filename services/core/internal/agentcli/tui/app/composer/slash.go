// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package composer

import slashmenu "github.com/GordenArcher/axon-core/internal/agentcli/tui/components/slash"

// The catalog lives beside the composer because filtering depends on the text
// the user is typing, not on the command handlers themselves.
var slashCommands = []slashmenu.Command{
	{Name: "new", Description: "Start a new conversation", Aliases: []string{"reset"}},
	{Name: "models", Description: "Choose the active model", Aliases: []string{"model", "choose"}},
	{Name: "resume", Description: "Resume a saved conversation", Aliases: []string{"sessions", "continue"}},
	{Name: "select", Description: "Enter selection mode for copy", Aliases: []string{"copy"}},
	{Name: "status", Description: "Show session details", Aliases: []string{"info"}},
	{Name: "usage", Description: "Show session usage"},
	{Name: "clear", Description: "Clear the transcript and start new"},
	{Name: "help", Description: "Show commands and keys", Aliases: []string{"?"}},
	{Name: "quit", Description: "Exit Axon", Aliases: []string{"exit"}},
}
