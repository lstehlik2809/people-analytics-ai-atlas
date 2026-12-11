ALTER TABLE responses ADD COLUMN survey_version INTEGER NOT NULL DEFAULT 1
  CHECK (survey_version IN (1, 2));
--> statement-breakpoint
ALTER TABLE responses ADD COLUMN review TEXT
  CHECK (review IN ('none', 'some', 'all'));
--> statement-breakpoint
ALTER TABLE responses ADD COLUMN collection_month TEXT;
--> statement-breakpoint
CREATE INDEX responses_version_profile ON responses (survey_version, teamSize, companySize, hq);
