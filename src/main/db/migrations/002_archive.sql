-- Phase 6c: archived pages are kept but left out of the everyday lists.
ALTER TABLE notes ADD COLUMN archived_at INTEGER;
