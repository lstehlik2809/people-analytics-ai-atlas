CREATE TABLE responses (
  receipt TEXT PRIMARY KEY NOT NULL,
  teamSize TEXT NOT NULL DEFAULT '',
  companySize TEXT NOT NULL DEFAULT '',
  hq TEXT NOT NULL DEFAULT '',
  ratings TEXT NOT NULL CHECK (json_valid(ratings))
);
