-- Additive member profile picture reference. Apply to the intended branch before deploying.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_key text;
