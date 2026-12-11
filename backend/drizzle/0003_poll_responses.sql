CREATE TABLE poll_responses (
  receipt TEXT PRIMARY KEY NOT NULL,
  policy TEXT NOT NULL DEFAULT '',
  ratings TEXT NOT NULL CHECK (json_valid(ratings)),
  collection_month TEXT NOT NULL
);
