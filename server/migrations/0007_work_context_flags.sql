-- Work-context flags derived from O*NET Work Context (see
-- ../data/work_context_flags.py for the canonical derivation):
--   desk_based     1 = sitting-dominant, indoors, low outdoors exposure
--   people_facing  1 = contact-with-others CX >= 4.5
-- NULL = unknown (no O*NET detailed-code match, e.g. BLS aggregate rows).
-- Apply with `wrangler d1 migrations apply careerality [--local|--remote]`
-- (wrangler dev also applies these to the local D1 automatically).
-- Keep in sync with src/db/schema.ts (drizzle-kit source of truth).

ALTER TABLE career_roi ADD COLUMN desk_based INTEGER;
ALTER TABLE career_roi ADD COLUMN people_facing INTEGER;
