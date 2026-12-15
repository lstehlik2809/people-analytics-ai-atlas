-- NULL preserves the unknown origin of existing ballots.
ALTER TABLE poll_responses ADD COLUMN sampling TEXT
  CHECK (sampling IS NULL OR json_valid(sampling));
