// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package planning

import (
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/GordenArcher/axon-core/internal/agentcli/planning/board"
	"github.com/GordenArcher/axon-core/internal/state"
	"github.com/google/uuid"
	_ "modernc.org/sqlite"
)

var (
	documentKinds = map[string]bool{
		"architecture": true,
		"decision":     true,
		"task":         true,
		"note":         true,
	}
	slugCleaner = regexp.MustCompile(`[^a-z0-9]+`)
)

// Document mirrors the JSON shape the desktop Planning database writes so the
// terminal agent and the editor read the same private workspace cards.
type Document struct {
	ID        string   `json:"id"`
	Kind      string   `json:"kind"`
	Title     string   `json:"title"`
	Content   string   `json:"content"`
	Pinned    bool     `json:"pinned"`
	BoardX    *float64 `json:"boardX"`
	BoardY    *float64 `json:"boardY"`
	CreatedAt string   `json:"createdAt"`
	UpdatedAt string   `json:"updatedAt"`
}

// BoardItem is one row of the whiteboard item table. Payload stays a generic
// object because each kind has its own geometry and style fields.
type BoardItem struct {
	ID        string         `json:"id"`
	Kind      string         `json:"kind"`
	Payload   map[string]any `json:"payload"`
	CreatedAt string         `json:"createdAt"`
	UpdatedAt string         `json:"updatedAt"`
}

type DocumentInput struct {
	ID      string
	Kind    string
	Title   string
	Content string
	Pinned  bool
}

// databasePath matches the desktop planner's slug plus path hash so both
// processes open the exact same planning.sqlite for a workspace.
func databasePath(folderPath string) (string, error) {
	normalized, err := filepath.Abs(folderPath)
	if err != nil {
		return "", err
	}
	normalized = filepath.Clean(normalized)
	slug := strings.Trim(slugCleaner.ReplaceAllString(
		strings.ToLower(filepath.Base(normalized)),
		"-",
	), "-")
	if len(slug) > 48 {
		slug = slug[:48]
	}
	if slug == "" {
		slug = "workspace"
	}
	sum := sha256.Sum256([]byte(normalized))
	hash := hex.EncodeToString(sum[:])[:16]
	directory := state.Path("planning", "workspaces", slug+"-"+hash)
	if err := os.MkdirAll(directory, 0o700); err != nil {
		return "", err
	}
	_ = os.Chmod(directory, 0o700)
	return filepath.Join(directory, "planning.sqlite"), nil
}

func nowISO() string {
	return time.Now().UTC().Format("2006-01-02T15:04:05.000Z")
}

func withDatabase(folderPath string, callback func(*sql.DB) error) error {
	databasePath, err := databasePath(folderPath)
	if err != nil {
		return err
	}
	database, err := sql.Open("sqlite", databasePath)
	if err != nil {
		return err
	}
	defer database.Close()
	_ = os.Chmod(databasePath, 0o600)
	if _, err := database.Exec("pragma journal_mode = wal;"); err != nil {
		return err
	}
	if _, err := database.Exec(`
		create table if not exists documents (
			id text primary key,
			kind text not null,
			title text not null,
			content text not null default '',
			pinned integer not null default 0,
			created_at text not null,
			updated_at text not null
		);
	`); err != nil {
		return err
	}
	rows, err := database.Query("pragma table_info(documents)")
	if err != nil {
		return err
	}
	columns := map[string]bool{}
	for rows.Next() {
		var cid int
		var name, columnType string
		var notNull, primaryKey int
		var defaultValue any
		if err := rows.Scan(&cid, &name, &columnType, &notNull, &defaultValue, &primaryKey); err != nil {
			rows.Close()
			return err
		}
		columns[name] = true
	}
	rows.Close()
	if !columns["board_x"] {
		if _, err := database.Exec("alter table documents add column board_x real"); err != nil {
			return err
		}
	}
	if !columns["board_y"] {
		if _, err := database.Exec("alter table documents add column board_y real"); err != nil {
			return err
		}
	}
	if _, err := database.Exec(`
		create table if not exists board_items (
			id text primary key,
			kind text not null,
			payload text not null,
			created_at text not null,
			updated_at text not null
		);
	`); err != nil {
		return err
	}
	return callback(database)
}

func ListDocuments(folderPath string) ([]Document, error) {
	documents := make([]Document, 0)
	err := withDatabase(folderPath, func(database *sql.DB) error {
		rows, err := database.Query(`
			select id, kind, title, content, pinned,
				board_x, board_y, created_at, updated_at
			from documents
			order by pinned desc, updated_at desc
		`)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			document, err := scanDocument(rows)
			if err != nil {
				return err
			}
			documents = append(documents, document)
		}
		return rows.Err()
	})
	return documents, err
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanDocument(row rowScanner) (Document, error) {
	var document Document
	var pinned int
	var boardX, boardY sql.NullFloat64
	if err := row.Scan(
		&document.ID,
		&document.Kind,
		&document.Title,
		&document.Content,
		&pinned,
		&boardX,
		&boardY,
		&document.CreatedAt,
		&document.UpdatedAt,
	); err != nil {
		return Document{}, err
	}
	document.Pinned = pinned == 1
	if boardX.Valid {
		value := boardX.Float64
		document.BoardX = &value
	}
	if boardY.Valid {
		value := boardY.Float64
		document.BoardY = &value
	}
	return document, nil
}

func SaveDocument(folderPath string, input DocumentInput) (Document, error) {
	if !documentKinds[input.Kind] {
		return Document{}, errors.New("Invalid planning document kind.")
	}
	title := strings.TrimSpace(input.Title)
	if title == "" {
		return Document{}, errors.New("Planning document title is required.")
	}
	if len([]rune(title)) > 240 {
		return Document{}, errors.New("Planning document title is too long.")
	}
	var saved Document
	err := withDatabase(folderPath, func(database *sql.DB) error {
		now := nowISO()
		id := strings.TrimSpace(input.ID)
		if id == "" {
			id = uuid.NewString()
		}
		createdAt := now
		var existingCreated string
		err := database.QueryRow(
			"select created_at from documents where id = ?",
			id,
		).Scan(&existingCreated)
		if err == nil {
			createdAt = existingCreated
		} else if !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		pinned := 0
		if input.Pinned {
			pinned = 1
		}
		if _, err := database.Exec(`
			insert into documents (id, kind, title, content, pinned, created_at, updated_at)
			values (?, ?, ?, ?, ?, ?, ?)
			on conflict(id) do update set
				kind = excluded.kind,
				title = excluded.title,
				content = excluded.content,
				pinned = excluded.pinned,
				updated_at = excluded.updated_at
		`, id, input.Kind, title, input.Content, pinned, createdAt, now); err != nil {
			return err
		}
		row := database.QueryRow(`
			select id, kind, title, content, pinned,
				board_x, board_y, created_at, updated_at
			from documents where id = ?
		`, id)
		saved, err = scanDocument(row)
		return err
	})
	return saved, err
}

func DeleteDocument(folderPath, id string) (bool, error) {
	if strings.TrimSpace(id) == "" {
		return false, nil
	}
	deleted := false
	err := withDatabase(folderPath, func(database *sql.DB) error {
		result, err := database.Exec("delete from documents where id = ?", id)
		if err != nil {
			return err
		}
		affected, err := result.RowsAffected()
		if err != nil {
			return err
		}
		deleted = affected > 0
		return nil
	})
	return deleted, err
}

func ListBoardItems(folderPath string) ([]BoardItem, error) {
	items := make([]BoardItem, 0)
	err := withDatabase(folderPath, func(database *sql.DB) error {
		rows, err := database.Query(`
			select id, kind, payload, created_at, updated_at
			from board_items order by created_at asc
		`)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			item, err := scanBoardItem(rows)
			if err != nil {
				return err
			}
			items = append(items, item)
		}
		return rows.Err()
	})
	return items, err
}

func scanBoardItem(row rowScanner) (BoardItem, error) {
	var item BoardItem
	var payload string
	if err := row.Scan(&item.ID, &item.Kind, &payload, &item.CreatedAt, &item.UpdatedAt); err != nil {
		return BoardItem{}, err
	}
	if err := json.Unmarshal([]byte(payload), &item.Payload); err != nil {
		return BoardItem{}, fmt.Errorf("corrupted board item payload: %w", err)
	}
	return item, nil
}

func SaveBoardItem(folderPath string, input board.Input) (BoardItem, error) {
	if err := board.ValidateBoardItem(input.Kind, input.Payload); err != nil {
		return BoardItem{}, err
	}
	encoded, err := json.Marshal(input.Payload)
	if err != nil {
		return BoardItem{}, err
	}
	var saved BoardItem
	err = withDatabase(folderPath, func(database *sql.DB) error {
		now := nowISO()
		id := strings.TrimSpace(input.ID)
		if id == "" {
			id = uuid.NewString()
		}
		createdAt := now
		var existingCreated string
		err := database.QueryRow(
			"select created_at from board_items where id = ?",
			id,
		).Scan(&existingCreated)
		if err == nil {
			createdAt = existingCreated
		} else if !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		if _, err := database.Exec(`
			insert into board_items (id, kind, payload, created_at, updated_at)
			values (?, ?, ?, ?, ?)
			on conflict(id) do update set
				kind = excluded.kind,
				payload = excluded.payload,
				updated_at = excluded.updated_at
		`, id, input.Kind, string(encoded), createdAt, now); err != nil {
			return err
		}
		row := database.QueryRow(`
			select id, kind, payload, created_at, updated_at
			from board_items where id = ?
		`, id)
		saved, err = scanBoardItem(row)
		return err
	})
	return saved, err
}

func DeleteBoardItem(folderPath, id string) (bool, error) {
	if strings.TrimSpace(id) == "" {
		return false, nil
	}
	deleted := false
	err := withDatabase(folderPath, func(database *sql.DB) error {
		result, err := database.Exec("delete from board_items where id = ?", id)
		if err != nil {
			return err
		}
		affected, err := result.RowsAffected()
		if err != nil {
			return err
		}
		deleted = affected > 0
		return nil
	})
	return deleted, err
}
