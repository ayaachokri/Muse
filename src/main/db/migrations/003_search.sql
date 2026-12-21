-- Phase 6d: search that ignores accents and also covers writing in sticky notes and text boxes.
-- The index is only a copy of the pages, so it is dropped here and filled again when MUSE opens.
DROP TABLE notes_fts;
CREATE VIRTUAL TABLE notes_fts USING fts5(
  note_id UNINDEXED,
  title,
  body,
  tokenize = 'trigram remove_diacritics 1'
);
