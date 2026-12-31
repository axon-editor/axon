// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package markdown

import (
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components/transcript/surface"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/theme"
	"github.com/charmbracelet/glamour"
	"github.com/charmbracelet/glamour/ansi"
	"github.com/charmbracelet/glamour/styles"
)

// Renderer owns one glamour instance per width. Rebuilding it on every delta
// would re-parse the style config and allocate word-wrapping state for each
// token, so the TUI keeps it alive until the terminal is resized.
type Renderer struct {
	renderer *glamour.TermRenderer
}

func New(width int) *Renderer {
	renderer, err := glamour.NewTermRenderer(
		glamour.WithStyles(style()),
		glamour.WithWordWrap(max(12, width)),
	)
	// A style error is a programming mistake, not a user-facing failure.
	// Falling back to plain text keeps the answer readable instead of dropping
	// the whole transcript.
	if err != nil {
		return &Renderer{}
	}
	return &Renderer{renderer: renderer}
}

func (r *Renderer) Render(content string) string {
	content = strings.TrimSpace(surface.Sanitize(content))
	if content == "" {
		return ""
	}
	if r.renderer == nil {
		return content
	}
	rendered, err := r.renderer.Render(content)
	if err != nil {
		return content
	}
	return strings.TrimRight(rendered, "\n")
}

func style() ansi.StyleConfig {
	palette := theme.Active()
	config := styles.DarkStyleConfig
	if !theme.IsDark() {
		config = styles.LightStyleConfig
	}

	config.Document.Margin = uintPtr(0)
	config.Document.BlockPrefix = ""
	config.Document.BlockSuffix = ""
	config.Document.Color = stringPtr(palette.Text)

	config.BlockQuote.Indent = uintPtr(1)
	config.BlockQuote.IndentToken = stringPtr("│ ")
	config.BlockQuote.Color = stringPtr(palette.Teal)

	config.Heading.Color = stringPtr(palette.Cyan)
	config.H1.Color = stringPtr(palette.Cyan)
	config.H2.Color = stringPtr(palette.Teal)
	config.H3.Color = stringPtr(palette.Teal)
	config.H4.Color = stringPtr(palette.Muted)
	config.H5.Color = stringPtr(palette.Muted)
	config.H6.Color = stringPtr(palette.Muted)

	// Glamour's default H2-H6 prefixes are literal "## " / "### ". The terminal
	// should never show markdown syntax when it has already parsed the heading.
	for index, heading := range []*ansi.StyleBlock{
		&config.H1,
		&config.H2,
		&config.H3,
		&config.H4,
		&config.H5,
		&config.H6,
	} {
		heading.Prefix = ""
		heading.Suffix = " "
		heading.BackgroundColor = nil
		heading.Bold = boolPtr(index < 3)
	}
	config.H1.Underline = boolPtr(true)

	config.Strong.Color = stringPtr(palette.Bright)
	config.Strong.Bold = boolPtr(true)
	config.Emph.Italic = boolPtr(true)
	config.Link.Color = stringPtr(palette.Cyan)
	config.LinkText.Color = stringPtr(palette.Teal)

	config.Code.Prefix = " "
	config.Code.Suffix = " "
	config.Code.Color = stringPtr(palette.Green)
	config.Code.BackgroundColor = stringPtr(palette.InlineSurface)

	config.CodeBlock.Margin = uintPtr(0)
	config.CodeBlock.BackgroundColor = stringPtr(palette.CodeSurface)
	config.CodeBlock.Color = stringPtr(palette.Text)
	if config.CodeBlock.Chroma != nil {
		chroma := *config.CodeBlock.Chroma
		chroma.Background = ansi.StylePrimitive{
			BackgroundColor: stringPtr(palette.CodeSurface),
		}
		config.CodeBlock.Chroma = &chroma
	}

	return config
}

func stringPtr(value string) *string {
	return &value
}

func uintPtr(value uint) *uint {
	return &value
}

func boolPtr(value bool) *bool {
	return &value
}
