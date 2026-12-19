ALTER TABLE profiles ADD COLUMN IF NOT EXISTS deactivated_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS archived_at timestamptz;
