BEGIN;
ALTER TABLE agreements ADD COLUMN terms_text text;
COMMIT;
