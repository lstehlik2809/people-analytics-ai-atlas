CREATE TABLE case_responses (
  receipt TEXT PRIMARY KEY NOT NULL,
  teamSize TEXT NOT NULL DEFAULT '',
  companySize TEXT NOT NULL DEFAULT '',
  hq TEXT NOT NULL DEFAULT '',
  ratings TEXT NOT NULL CHECK (json_valid(ratings)),
  collection_month TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX case_responses_profile ON case_responses (teamSize, companySize, hq);
