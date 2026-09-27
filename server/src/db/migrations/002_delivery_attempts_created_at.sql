-- Migration 002: Harmonisation de la colonne created_at pour delivery_attempts
ALTER TABLE delivery_attempts ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
UPDATE delivery_attempts SET created_at = attempted_at WHERE created_at IS NULL;
