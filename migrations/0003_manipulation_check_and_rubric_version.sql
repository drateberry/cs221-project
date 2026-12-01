-- Manipulation check: after the blame step, each participant says whether the
-- advisor recommended an option. Lets us show Verdict was perceived as
-- recommending and Reasons/Socratic were not.
ALTER TABLE responses ADD COLUMN check_answer TEXT CHECK (check_answer IN ('A', 'B', 'none', 'unsure'));
ALTER TABLE responses ADD COLUMN check_at TEXT;

-- Which rubric version each score was given under (the rubric must be fixed
-- before testing; this makes a mid-study change visible).
ALTER TABLE scores ADD COLUMN rubric_version TEXT NOT NULL DEFAULT '';
