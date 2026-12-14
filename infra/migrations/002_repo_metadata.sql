ALTER TABLE repositories
    ADD COLUMN IF NOT EXISTS source_url TEXT,
    ADD COLUMN IF NOT EXISTS last_indexed_commit TEXT;
