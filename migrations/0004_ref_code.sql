-- The agency's own reference code (e.g. from the import spreadsheet). Falls back to the id when empty.
ALTER TABLE properties ADD COLUMN ref_code TEXT NOT NULL DEFAULT '';
CREATE INDEX idx_props_ref_code ON properties(ref_code);
