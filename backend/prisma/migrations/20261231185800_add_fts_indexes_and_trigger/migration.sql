-- Phase 7: PostgreSQL Full-Text Search (tsvector + GIN + weighted trigger)
CREATE INDEX IF NOT EXISTS "pages_search_vector_gin_idx" ON "pages" USING GIN ("search_vector");
CREATE INDEX IF NOT EXISTS "database_cells_value_gin_idx" ON "database_cells" USING GIN ("value");

CREATE OR REPLACE FUNCTION pages_search_vector_trigger() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('english', COALESCE(NEW.title, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(NEW.plain_text, '')), 'B');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pages_search_vector_update ON "pages";
CREATE TRIGGER pages_search_vector_update
BEFORE INSERT OR UPDATE OF "title", "plain_text" ON "pages"
FOR EACH ROW EXECUTE FUNCTION pages_search_vector_trigger();

UPDATE "pages"
SET "search_vector" =
  setweight(to_tsvector('english', COALESCE("title", '')), 'A') ||
  setweight(to_tsvector('english', COALESCE("plain_text", '')), 'B');
