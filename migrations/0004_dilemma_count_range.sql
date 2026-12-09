-- Dilemma count per participant becomes a range: each new participant gets a
-- count drawn uniformly from [min, max] (min = max means a fixed count).
-- The old dilemmas_per_participant column is kept but no longer read.
ALTER TABLE settings ADD COLUMN dilemmas_min INTEGER NOT NULL DEFAULT 1 CHECK (dilemmas_min BETWEEN 1 AND 10);
ALTER TABLE settings ADD COLUMN dilemmas_max INTEGER NOT NULL DEFAULT 1 CHECK (dilemmas_max BETWEEN 1 AND 10);
UPDATE settings SET dilemmas_min = dilemmas_per_participant, dilemmas_max = dilemmas_per_participant;

-- The range each participant's count was drawn from, so analysis can tell
-- fixed-count participants from randomly-counted ones. NULL for participants
-- who joined before this migration (their count was fixed).
ALTER TABLE participants ADD COLUMN count_min INTEGER;
ALTER TABLE participants ADD COLUMN count_max INTEGER;
