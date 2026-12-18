// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package catalog

import "github.com/GordenArcher/axon-core/internal/ai"

// ModelsRefreshedMsg replaces the CLI catalog after OpenCode reports a
// provider, credential, model, or installation change. Bubble Tea delivers it
// from the background watcher without interrupting an active stream.
type ModelsRefreshedMsg struct {
	Models []ai.ModelInfo
}
