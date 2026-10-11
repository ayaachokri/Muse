-- MUSE schema v1. See docs/DATA_MODEL.md.
-- Timestamps: INTEGER epoch ms (UTC). IDs: UUIDv4 TEXT. Booleans: INTEGER 0/1.

CREATE TABLE collections (
  id          TEXT PRIMARY KEY,
  parent_id   TEXT REFERENCES collections(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  icon        TEXT,
  color       TEXT,
  cover_json  TEXT,
  sort_order  REAL NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_collections_parent ON collections(parent_id, sort_order);

-- `seq` is a stable integer key; `id` is the public identifier.
CREATE TABLE notes (
  seq                INTEGER PRIMARY KEY AUTOINCREMENT,
  id                 TEXT NOT NULL UNIQUE,
  collection_id      TEXT REFERENCES collections(id) ON DELETE SET NULL,
  title              TEXT NOT NULL DEFAULT '',
  content_json       TEXT NOT NULL,
  objects_json       TEXT NOT NULL DEFAULT '[]',
  style_json         TEXT NOT NULL,
  layout_json        TEXT NOT NULL,
  plain_text         TEXT NOT NULL DEFAULT '',
  excerpt            TEXT NOT NULL DEFAULT '',
  word_count         INTEGER NOT NULL DEFAULT 0,
  doc_schema_version INTEGER NOT NULL DEFAULT 1,
  revision           INTEGER NOT NULL DEFAULT 1,
  is_pinned          INTEGER NOT NULL DEFAULT 0,
  is_favorite        INTEGER NOT NULL DEFAULT 0,
  sort_order         REAL NOT NULL DEFAULT 0,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  last_opened_at     INTEGER,
  deleted_at         INTEGER
);
CREATE INDEX idx_notes_collection ON notes(collection_id, deleted_at, sort_order);
CREATE INDEX idx_notes_updated    ON notes(deleted_at, updated_at DESC);
CREATE INDEX idx_notes_pinned     ON notes(is_pinned, deleted_at);

CREATE TABLE tags (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL COLLATE NOCASE UNIQUE,
  color TEXT
);
CREATE TABLE note_tags (
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  tag_id  TEXT NOT NULL REFERENCES tags(id)  ON DELETE CASCADE,
  PRIMARY KEY (note_id, tag_id)
);
CREATE INDEX idx_note_tags_tag ON note_tags(tag_id);

-- User-created presets (built-ins live in code). Self-contained token snapshot.
CREATE TABLE themes (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  based_on    TEXT,
  tokens_json TEXT NOT NULL,
  schema_ver  INTEGER NOT NULL DEFAULT 1,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE TABLE theme_favorites (
  theme_id   TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);

-- Content-addressed assets (files live in userData/assets/<aa>/<sha256>.<ext>)
CREATE TABLE assets (
  id            TEXT PRIMARY KEY,
  kind          TEXT NOT NULL CHECK (kind IN ('image','font')),
  mime          TEXT NOT NULL,
  ext           TEXT NOT NULL,
  byte_size     INTEGER NOT NULL,
  width         INTEGER,
  height        INTEGER,
  original_name TEXT,
  created_at    INTEGER NOT NULL
);
CREATE TABLE asset_refs (
  note_id  TEXT NOT NULL REFERENCES notes(id)  ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  PRIMARY KEY (note_id, asset_id)
);
CREATE INDEX idx_asset_refs_asset ON asset_refs(asset_id);

CREATE TABLE note_revisions (
  id           TEXT PRIMARY KEY,
  note_id      TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  created_at   INTEGER NOT NULL,
  reason       TEXT NOT NULL CHECK (reason IN ('interval','theme-apply','pre-delete','manual','pre-restore')),
  title        TEXT NOT NULL,
  content_json TEXT NOT NULL,
  objects_json TEXT NOT NULL,
  style_json   TEXT NOT NULL,
  layout_json  TEXT NOT NULL
);
CREATE INDEX idx_revisions_note ON note_revisions(note_id, created_at DESC);

CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Standalone FTS table (not external-content) so VACUUM can never desync rowids.
-- Trigram tokenizer = substring search that also works for CJK text.
CREATE VIRTUAL TABLE notes_fts USING fts5(
  note_id UNINDEXED,
  title,
  body,
  tokenize = 'trigram'
);
