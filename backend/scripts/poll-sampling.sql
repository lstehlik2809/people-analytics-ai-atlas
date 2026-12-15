-- Private D1 analysis only. One row per task per ballot before aggregation.
-- A blank answer is distinct from an explicit "not recent".
WITH tasks AS (
  SELECT p.receipt, a.value AS task FROM poll_responses p, json_each(p.sampling, '$.assigned') a
  UNION
  SELECT p.receipt, r.key FROM poll_responses p, json_each(p.ratings) r
), observations AS (
  SELECT t.task,
    EXISTS (SELECT 1 FROM json_each(p.sampling, '$.assigned') WHERE value = t.task) AS assigned,
    EXISTS (SELECT 1 FROM json_each(p.sampling, '$.shown') WHERE value = t.task) AS shown,
    coalesce(json_extract(p.sampling, '$.sources.' || t.task), 'unknown') AS source,
    json_extract(p.ratings, '$.' || t.task || '.used') AS used
  FROM tasks t JOIN poll_responses p USING (receipt)
)
SELECT task, sum(assigned) AS assigned, sum(shown) AS shown,
  sum(source = 'randomly_assigned') AS answered_in_offer,
  sum(shown AND used IS NULL) AS shown_unanswered,
  sum(shown AND source = 'self_selected') AS shown_answered_elsewhere,
  sum(source = 'randomly_assigned' AND used = 'yes') AS random_yes,
  sum(source = 'randomly_assigned' AND used = 'no') AS random_no,
  sum(source = 'randomly_assigned' AND used = 'not-recent') AS random_not_recent,
  sum(source = 'self_selected' AND used = 'yes') AS self_yes,
  sum(source = 'self_selected' AND used = 'no') AS self_no,
  sum(source = 'self_selected' AND used = 'not-recent') AS self_not_recent,
  sum(source = 'unknown' AND used IS NOT NULL) AS legacy_answers
FROM observations GROUP BY task ORDER BY task;
