// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package board

import (
	"errors"
	"fmt"
	"math"
	"regexp"
	"strings"
)

const (
	defaultInkColor       = "var(--axon-editor-foreground)"
	defaultStickyColor    = "#fde68a"
	defaultStrokeWidth    = 2.0
	defaultShape          = "rect"
	defaultShapeWidth     = 120.0
	defaultShapeHeight    = 80.0
	defaultTextWidth      = 280.0
	defaultFontSize       = 16.0
	defaultStickyWidth    = 190.0
	defaultStickyHeight   = 160.0
	defaultImageWidth     = 240.0
	defaultImageHeight    = 160.0
	textLineHeight        = 1.4
	averageGlyphWidthEm   = 0.6
	minStrokePointCount   = 2
	maxStrokePointCount   = 10_000
	maxColorLength        = 64
	maxStrokeWidth        = 64.0
	maxTextLength         = 20_000
	maxAltLength          = 240
	maxImageDataURLLength = 12_000_000
	maxBound              = 1_000_000.0
	minFontSize           = 4.0
	maxFontSize           = 200.0
)

var (
	boardItemKinds = map[string]bool{
		"stroke": true, "shape": true, "text": true, "sticky": true, "image": true,
	}
	boardShapeKinds = map[string]bool{
		"rect": true, "ellipse": true, "line": true, "arrow": true,
	}
	imageMimePattern = regexp.MustCompile(`^data:(image/[^;,]+)`)
)

// Input is one validated board item ready to persist.
type Input struct {
	ID      string
	Kind    string
	Payload map[string]any
}

func readNumber(args map[string]any, key string) (float64, bool, error) {
	value, exists := args[key]
	if !exists || value == nil {
		return 0, false, nil
	}
	number, ok := value.(float64)
	if !ok || math.IsNaN(number) || math.IsInf(number, 0) {
		return 0, false, fmt.Errorf("%s must be a finite number.", key)
	}
	return number, true, nil
}

func ReadString(args map[string]any, key string) (string, bool, error) {
	value, exists := args[key]
	if !exists || value == nil {
		return "", false, nil
	}
	text, ok := value.(string)
	if !ok {
		return "", false, fmt.Errorf("%s must be a string.", key)
	}
	return text, true, nil
}

func readBool(args map[string]any, key string) (bool, bool, error) {
	value, exists := args[key]
	if !exists || value == nil {
		return false, false, nil
	}
	flag, ok := value.(bool)
	if !ok {
		return false, false, fmt.Errorf("%s must be a boolean.", key)
	}
	return flag, true, nil
}

func ReadRequiredID(args map[string]any) (string, error) {
	id, _, err := ReadString(args, "id")
	if err != nil {
		return "", err
	}
	id = strings.TrimSpace(id)
	if id == "" {
		return "", errors.New("A board item id is required.")
	}
	return id, nil
}

func readPoints(args map[string]any) ([]float64, bool, error) {
	raw, exists := args["points"]
	if !exists || raw == nil {
		return nil, false, nil
	}
	values, ok := raw.([]any)
	if !ok {
		return nil, false, errors.New("points must be a flat [x, y, ...] array with at least two finite pairs.")
	}
	if len(values) < minStrokePointCount*2 || len(values)%2 != 0 {
		return nil, false, errors.New("points must be a flat [x, y, ...] array with at least two finite pairs.")
	}
	points := make([]float64, 0, len(values))
	for _, entry := range values {
		number, ok := entry.(float64)
		if !ok || math.IsNaN(number) || math.IsInf(number, 0) {
			return nil, false, errors.New("points must be a flat [x, y, ...] array with at least two finite pairs.")
		}
		points = append(points, number)
	}
	return points, true, nil
}

func strokeBounds(points []float64) (x, y, width, height float64) {
	if len(points) < 2 {
		return 0, 0, 0, 0
	}
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	for index := 0; index < len(points); index += 2 {
		minX = math.Min(minX, points[index])
		maxX = math.Max(maxX, points[index])
		minY = math.Min(minY, points[index+1])
		maxY = math.Max(maxY, points[index+1])
	}
	return minX, minY, maxX - minX, maxY - minY
}

func translatePoints(points []float64, dx, dy float64) []float64 {
	moved := append([]float64(nil), points...)
	if dx == 0 && dy == 0 {
		return moved
	}
	for index := 0; index < len(moved); index += 2 {
		moved[index] += dx
		moved[index+1] += dy
	}
	return moved
}

func estimateTextHeight(text string, width, fontSize float64) float64 {
	glyphWidth := math.Max(1, fontSize*averageGlyphWidthEm)
	charsPerLine := math.Max(1, math.Floor(width/glyphWidth))
	lineCount := 0
	for _, line := range strings.Split(text, "\n") {
		lines := int(math.Ceil(float64(len(line)) / charsPerLine))
		if lines < 1 {
			lines = 1
		}
		lineCount += lines
	}
	if lineCount < 1 {
		lineCount = 1
	}
	return math.Ceil(float64(lineCount) * fontSize * textLineHeight)
}

func finiteInBounds(value any) bool {
	number, ok := value.(float64)
	return ok && !math.IsNaN(number) && !math.IsInf(number, 0) && math.Abs(number) <= maxBound
}

func positiveInBounds(value any) bool {
	number, ok := value.(float64)
	return ok && number > 0 && number <= maxBound
}

func validColor(value any) bool {
	text, ok := value.(string)
	return ok && len(text) > 0 && len(text) <= maxColorLength
}

func validText(value any) bool {
	text, ok := value.(string)
	return ok && len(text) <= maxTextLength
}

func hasBox(payload map[string]any, allowSigned bool) bool {
	for _, key := range []string{"x", "y", "width", "height"} {
		if !finiteInBounds(payload[key]) {
			return false
		}
	}
	if allowSigned {
		return true
	}
	return positiveInBounds(payload["width"]) && positiveInBounds(payload["height"])
}

// ValidateBoardItem mirrors the desktop guard so terminal writes cannot insert
// malformed geometry or oversized payloads into the shared SQLite rows.
func ValidateBoardItem(kind string, payload map[string]any) error {
	if payload == nil {
		return errors.New("board item payload is required")
	}
	switch kind {
	case "stroke":
		points, ok := payload["points"].([]any)
		if !ok {
			if typed, typedOK := payload["points"].([]float64); typedOK {
				points = make([]any, len(typed))
				for index, value := range typed {
					points[index] = value
				}
				ok = true
			}
		}
		if !ok || len(points) < minStrokePointCount*2 || len(points) > maxStrokePointCount*2 || len(points)%2 != 0 {
			return errors.New("invalid stroke points")
		}
		for _, point := range points {
			if !finiteInBounds(point) {
				return errors.New("invalid stroke point")
			}
		}
		if !validColor(payload["color"]) || !positiveInBounds(payload["width"]) || payload["width"].(float64) > maxStrokeWidth {
			return errors.New("invalid stroke style")
		}
		return nil
	case "shape":
		shape, _ := payload["shape"].(string)
		if !boardShapeKinds[shape] || !hasBox(payload, true) || !validColor(payload["color"]) ||
			!positiveInBounds(payload["strokeWidth"]) || payload["strokeWidth"].(float64) > maxStrokeWidth {
			return errors.New("invalid shape payload")
		}
		if _, ok := payload["filled"].(bool); !ok {
			return errors.New("invalid shape fill")
		}
		return nil
	case "text":
		fontSize, ok := payload["fontSize"].(float64)
		if !hasBox(payload, false) || !validText(payload["text"]) || !validColor(payload["color"]) ||
			!ok || fontSize < minFontSize || fontSize > maxFontSize {
			return errors.New("invalid text payload")
		}
		return nil
	case "sticky":
		if !hasBox(payload, false) || !validText(payload["text"]) || !validColor(payload["color"]) {
			return errors.New("invalid sticky payload")
		}
		return nil
	case "image":
		src, _ := payload["src"].(string)
		alt, _ := payload["alt"].(string)
		if !hasBox(payload, false) || !strings.HasPrefix(src, "data:image/") ||
			len(src) > maxImageDataURLLength || len(alt) > maxAltLength {
			return errors.New("invalid image payload")
		}
		return nil
	default:
		return errors.New("invalid board item kind")
	}
}

func payloadNumber(payload map[string]any, key string) float64 {
	value, _ := payload[key].(float64)
	return value
}

func imageMimeType(src string) string {
	match := imageMimePattern.FindStringSubmatch(src)
	if len(match) > 1 {
		return match[1]
	}
	return "image"
}

func SummarizeItem(id, kind, createdAt, updatedAt string, payload map[string]any, includeDetails bool) map[string]any {
	base := map[string]any{
		"id": id, "kind": kind,
		"createdAt": createdAt, "updatedAt": updatedAt,
	}
	switch kind {
	case "stroke":
		points := payloadNumberSlice(payload["points"])
		x, y, _, height := strokeBounds(points)
		result := map[string]any{
			"x": x, "y": y, "height": height,
			"color": payload["color"], "width": payload["width"],
			"pointCount": len(points) / 2,
		}
		for key, value := range base {
			result[key] = value
		}
		// "width" is the stroke thickness in the summary, matching the desktop
		// tool contract; geometry width is not meaningful for freehand ink.
		if includeDetails {
			result["points"] = points
		}
		return result
	case "shape", "text", "sticky":
		for key, value := range payload {
			base[key] = value
		}
		return base
	default:
		src, _ := payload["src"].(string)
		base["x"] = payload["x"]
		base["y"] = payload["y"]
		base["width"] = payload["width"]
		base["height"] = payload["height"]
		base["alt"] = payload["alt"]
		base["mimeType"] = imageMimeType(src)
		base["dataUrlLength"] = len(src)
		return base
	}
}

func payloadNumberSlice(value any) []float64 {
	if typed, ok := value.([]float64); ok {
		return typed
	}
	values, ok := value.([]any)
	if !ok {
		return []float64{}
	}
	result := make([]float64, 0, len(values))
	for _, entry := range values {
		if number, ok := entry.(float64); ok {
			result = append(result, number)
		}
	}
	return result
}

func BuildCreateInput(args map[string]any) (Input, error) {
	kind, _, err := ReadString(args, "kind")
	if err != nil {
		return Input{}, err
	}
	kind = strings.TrimSpace(kind)
	if !boardItemKinds[kind] {
		return Input{}, errors.New("kind must be one of: stroke, shape, text, sticky, image.")
	}
	rawX, hasX, err := readNumber(args, "x")
	if err != nil {
		return Input{}, err
	}
	rawY, hasY, err := readNumber(args, "y")
	if err != nil {
		return Input{}, err
	}
	color, hasColor, err := ReadString(args, "color")
	if err != nil {
		return Input{}, err
	}
	x, y := 0.0, 0.0
	if hasX {
		x = rawX
	}
	if hasY {
		y = rawY
	}
	payload := map[string]any{"x": x, "y": y}
	switch kind {
	case "stroke":
		points, hasPoints, err := readPoints(args)
		if err != nil {
			return Input{}, err
		}
		if !hasPoints {
			return Input{}, errors.New("A stroke requires points as a flat [x, y, ...] array.")
		}
		boundsX, boundsY, _, _ := strokeBounds(points)
		dx, dy := 0.0, 0.0
		if hasX || hasY {
			dx = x - boundsX
			dy = y - boundsY
		}
		width, hasWidth, err := readNumber(args, "width")
		if err != nil {
			return Input{}, err
		}
		if !hasWidth {
			width = defaultStrokeWidth
		}
		if !hasColor {
			color = defaultInkColor
		}
		payload = map[string]any{
			"points": translatePoints(points, dx, dy),
			"color":  color,
			"width":  width,
		}
	case "shape":
		shape, _, _ := ReadString(args, "shape")
		if shape == "" {
			shape = defaultShape
		}
		if !boardShapeKinds[shape] {
			return Input{}, errors.New("shape must be one of: rect, ellipse, line, arrow.")
		}
		width, hasWidth, err := readNumber(args, "width")
		if err != nil {
			return Input{}, err
		}
		height, hasHeight, err := readNumber(args, "height")
		if err != nil {
			return Input{}, err
		}
		if !hasWidth {
			width = defaultShapeWidth
		}
		if !hasHeight {
			height = defaultShapeHeight
		}
		strokeWidth, hasStrokeWidth, err := readNumber(args, "strokeWidth")
		if err != nil {
			return Input{}, err
		}
		if !hasStrokeWidth {
			strokeWidth = defaultStrokeWidth
		}
		filled, _, err := readBool(args, "filled")
		if err != nil {
			return Input{}, err
		}
		if !hasColor {
			color = defaultInkColor
		}
		payload = map[string]any{
			"shape": shape, "x": x, "y": y, "width": width, "height": height,
			"color": color, "strokeWidth": strokeWidth, "filled": filled,
		}
	case "text", "sticky":
		text, _, err := ReadString(args, "text")
		if err != nil {
			return Input{}, err
		}
		if strings.TrimSpace(text) == "" {
			return Input{}, errors.New("A " + kind + " item requires non-empty text.")
		}
		width, hasWidth, err := readNumber(args, "width")
		if err != nil {
			return Input{}, err
		}
		height, hasHeight, err := readNumber(args, "height")
		if err != nil {
			return Input{}, err
		}
		if kind == "text" {
			fontSize, hasFontSize, err := readNumber(args, "fontSize")
			if err != nil {
				return Input{}, err
			}
			if !hasFontSize {
				fontSize = defaultFontSize
			}
			if !hasWidth {
				width = defaultTextWidth
			}
			if !hasHeight {
				height = estimateTextHeight(text, width, fontSize)
			}
			if !hasColor {
				color = defaultInkColor
			}
			payload = map[string]any{
				"x": x, "y": y, "width": width, "height": height,
				"text": text, "color": color, "fontSize": fontSize,
			}
		} else {
			if !hasWidth {
				width = defaultStickyWidth
			}
			if !hasHeight {
				height = defaultStickyHeight
			}
			if !hasColor {
				color = defaultStickyColor
			}
			payload = map[string]any{
				"x": x, "y": y, "width": width, "height": height,
				"text": text, "color": color,
			}
		}
	case "image":
		src, _, err := ReadString(args, "src")
		if err != nil {
			return Input{}, err
		}
		if strings.TrimSpace(src) == "" {
			return Input{}, errors.New("An image item requires an inline image data URL in src.")
		}
		width, hasWidth, err := readNumber(args, "width")
		if err != nil {
			return Input{}, err
		}
		height, hasHeight, err := readNumber(args, "height")
		if err != nil {
			return Input{}, err
		}
		alt, _, err := ReadString(args, "alt")
		if err != nil {
			return Input{}, err
		}
		if !hasWidth {
			width = defaultImageWidth
		}
		if !hasHeight {
			height = defaultImageHeight
		}
		payload = map[string]any{
			"x": x, "y": y, "width": width, "height": height,
			"src": src, "alt": alt,
		}
	}
	return Input{Kind: kind, Payload: payload}, nil
}

func BuildUpdateInput(itemID, itemKind string, itemPayload map[string]any, args map[string]any) (Input, error) {
	dx, _, err := readNumber(args, "dx")
	if err != nil {
		return Input{}, err
	}
	dy, _, err := readNumber(args, "dy")
	if err != nil {
		return Input{}, err
	}
	color, hasColor, err := ReadString(args, "color")
	if err != nil {
		return Input{}, err
	}
	payload := map[string]any{}
	for key, value := range itemPayload {
		payload[key] = value
	}
	existingX := payloadNumber(payload, "x")
	existingY := payloadNumber(payload, "y")
	rawX, hasX, err := readNumber(args, "x")
	if err != nil {
		return Input{}, err
	}
	rawY, hasY, err := readNumber(args, "y")
	if err != nil {
		return Input{}, err
	}
	rawWidth, hasWidth, err := readNumber(args, "width")
	if err != nil {
		return Input{}, err
	}
	rawHeight, hasHeight, err := readNumber(args, "height")
	if err != nil {
		return Input{}, err
	}
	switch itemKind {
	case "stroke":
		points, hasPoints, err := readPoints(args)
		if err != nil {
			return Input{}, err
		}
		if !hasPoints {
			points = payloadNumberSlice(payload["points"])
		}
		if hasX || hasY {
			boundsX, boundsY, _, _ := strokeBounds(points)
			targetX := boundsX
			targetY := boundsY
			if hasX {
				targetX = rawX
			}
			if hasY {
				targetY = rawY
			}
			points = translatePoints(points, targetX-boundsX, targetY-boundsY)
		}
		points = translatePoints(points, dx, dy)
		width := payloadNumber(payload, "width")
		if hasWidth {
			width = rawWidth
		}
		if hasColor {
			payload["color"] = color
		}
		payload["points"] = points
		payload["width"] = width
	case "shape":
		x := existingX + dx
		y := existingY + dy
		if hasX {
			x = rawX + dx
		}
		if hasY {
			y = rawY + dy
		}
		width := payloadNumber(payload, "width")
		height := payloadNumber(payload, "height")
		if hasWidth {
			width = rawWidth
		}
		if hasHeight {
			height = rawHeight
		}
		shape, _, _ := ReadString(args, "shape")
		if shape != "" {
			payload["shape"] = shape
		}
		if hasColor {
			payload["color"] = color
		}
		strokeWidth, hasStrokeWidth, err := readNumber(args, "strokeWidth")
		if err != nil {
			return Input{}, err
		}
		if hasStrokeWidth {
			payload["strokeWidth"] = strokeWidth
		}
		filled, hasFilled, err := readBool(args, "filled")
		if err != nil {
			return Input{}, err
		}
		if hasFilled {
			payload["filled"] = filled
		}
		payload["x"], payload["y"], payload["width"], payload["height"] = x, y, width, height
	case "text":
		textPatch, hasText, err := ReadString(args, "text")
		if err != nil {
			return Input{}, err
		}
		text := textPatch
		if !hasText {
			text, _ = payload["text"].(string)
		}
		if strings.TrimSpace(text) == "" {
			return Input{}, errors.New("Text cannot be empty; delete the item instead.")
		}
		fontSize, hasFontSize, err := readNumber(args, "fontSize")
		if err != nil {
			return Input{}, err
		}
		if !hasFontSize {
			fontSize = payloadNumber(payload, "fontSize")
		}
		width := payloadNumber(payload, "width")
		if hasWidth {
			width = rawWidth
		}
		height := payloadNumber(payload, "height")
		if hasHeight {
			height = rawHeight
		} else if hasText || hasWidth || hasFontSize {
			height = estimateTextHeight(text, width, fontSize)
		}
		x := existingX + dx
		y := existingY + dy
		if hasX {
			x = rawX + dx
		}
		if hasY {
			y = rawY + dy
		}
		if hasColor {
			payload["color"] = color
		}
		payload["x"], payload["y"], payload["width"], payload["height"] = x, y, width, height
		payload["text"], payload["fontSize"] = text, fontSize
	case "sticky":
		textPatch, hasText, err := ReadString(args, "text")
		if err != nil {
			return Input{}, err
		}
		text := textPatch
		if !hasText {
			text, _ = payload["text"].(string)
		}
		if strings.TrimSpace(text) == "" {
			return Input{}, errors.New("Text cannot be empty; delete the item instead.")
		}
		x := existingX + dx
		y := existingY + dy
		if hasX {
			x = rawX + dx
		}
		if hasY {
			y = rawY + dy
		}
		width := payloadNumber(payload, "width")
		height := payloadNumber(payload, "height")
		if hasWidth {
			width = rawWidth
		}
		if hasHeight {
			height = rawHeight
		}
		if hasColor {
			payload["color"] = color
		}
		payload["x"], payload["y"], payload["width"], payload["height"] = x, y, width, height
		payload["text"] = text
	default:
		x := existingX + dx
		y := existingY + dy
		if hasX {
			x = rawX + dx
		}
		if hasY {
			y = rawY + dy
		}
		width := payloadNumber(payload, "width")
		height := payloadNumber(payload, "height")
		if hasWidth {
			width = rawWidth
		}
		if hasHeight {
			height = rawHeight
		}
		src, hasSrc, err := ReadString(args, "src")
		if err != nil {
			return Input{}, err
		}
		if hasSrc {
			payload["src"] = src
		}
		alt, hasAlt, err := ReadString(args, "alt")
		if err != nil {
			return Input{}, err
		}
		if hasAlt {
			payload["alt"] = alt
		}
		payload["x"], payload["y"], payload["width"], payload["height"] = x, y, width, height
	}
	return Input{ID: itemID, Kind: itemKind, Payload: payload}, nil
}
