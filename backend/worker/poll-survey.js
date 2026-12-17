// Version 4: a two-tap poll about the respondent's most recent case of each task.
export const pollUses = ['yes', 'no', 'not-recent'];
export const pollOutcomes = ['light-edits', 'substantial-fixes', 'error-caught', 'not-usable'];
export const pollReasons = ['not-allowed', 'not-useful', 'no-habit'];
export const pollPolicies = ['yes', 'restricted', 'no', 'unsure'];

const followUps = {yes: ['outcome', pollOutcomes], no: ['reason', pollReasons]};

// Return a canonical object so key order does not change the stored JSON.
function normalizeAnswer(answer) {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return null;
  const {used} = answer;
  if (!pollUses.includes(used)) return null;
  const [field, choices] = followUps[used] || [];
  const keys = Object.keys(answer);
  if (keys.some(key => key !== 'used' && key !== field)) return null;
  if (!field || answer[field] === undefined) return {used};
  return choices.includes(answer[field]) ? {used, [field]: answer[field]} : null;
}

export function pollRatings(ratings, skills) {
  if (Object.keys(ratings).some(key => !skills.includes(key))) return null;
  const normalized = {};
  for (const id of skills) {
    if (!Object.hasOwn(ratings, id)) continue;
    const answer = normalizeAnswer(ratings[id]);
    if (answer === null) return null;
    normalized[id] = answer;
  }
  return normalized;
}

// Assignment is separate from exposure and from the surface of the first answer.
// Keep this field optional for older clients. Never accept arbitrary event data.
export function pollSampling(value, ratings, skills) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const {revision, anchor, entry, assigned, shown, sources} = value;
  const distinct = ids => Array.isArray(ids) && ids.length <= 3 && new Set(ids).size === ids.length;
  if (Object.keys(value).length !== 6 || !Number.isSafeInteger(revision) || revision < 1 ||
      !['skill', 'survey'].includes(entry) || !skills.includes(anchor) ||
      !distinct(assigned) || !distinct(shown) ||
      !assigned.every(id => skills.includes(id) && id !== anchor) ||
      !shown.every(id => assigned.includes(id)) ||
      !sources || typeof sources !== 'object' || Array.isArray(sources) ||
      sources[anchor] !== 'self_selected' || Object.keys(sources).length !== Object.keys(ratings).length) return null;
  for (const id of Object.keys(ratings)) {
    const source = sources[id];
    if (!['self_selected', 'randomly_assigned', 'unknown'].includes(source) ||
        (source === 'randomly_assigned' && !shown.includes(id)) ||
        (source === 'unknown' && assigned.includes(id))) return null;
  }
  if (!Object.hasOwn(ratings, anchor)) return null;
  return {revision, anchor, entry, assigned, shown, sources};
}

export async function savePollBallot(db, receipt, ratings, policy, month, sampling) {
  // A slow request from a previous page load must not erase exposures or edits.
  // Preserve the original draw, first-answer sources and every prior exposure.
  const saved = await db.prepare(`
    INSERT INTO poll_responses (receipt, policy, ratings, collection_month, sampling)
    SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM responses WHERE receipt = ?)
      AND NOT EXISTS (SELECT 1 FROM case_responses WHERE receipt = ?)
    ON CONFLICT(receipt) DO UPDATE SET policy=excluded.policy, ratings=excluded.ratings, sampling=excluded.sampling
    WHERE poll_responses.sampling IS NULL OR (
      json_extract(excluded.sampling, '$.revision') > json_extract(poll_responses.sampling, '$.revision')
      AND ((
        json_extract(excluded.sampling, '$.anchor') = json_extract(poll_responses.sampling, '$.anchor')
        AND json_extract(excluded.sampling, '$.entry') = json_extract(poll_responses.sampling, '$.entry')
        AND json_extract(excluded.sampling, '$.assigned') = json_extract(poll_responses.sampling, '$.assigned')
      ) OR (
        -- A ballot started in Quick poll can get its first draw on a new skill card.
        json_extract(poll_responses.sampling, '$.entry') = 'survey'
        AND json_array_length(poll_responses.sampling, '$.assigned') = 0
        AND json_extract(excluded.sampling, '$.entry') = 'skill'
        AND NOT EXISTS (
          SELECT 1 FROM json_each(poll_responses.ratings) AS old
          WHERE old.key = json_extract(excluded.sampling, '$.anchor')
             OR old.key IN (SELECT value FROM json_each(excluded.sampling, '$.assigned'))
        )
      ))
      AND NOT EXISTS (
        SELECT value FROM json_each(poll_responses.sampling, '$.shown')
        EXCEPT SELECT value FROM json_each(excluded.sampling, '$.shown')
      )
      AND NOT EXISTS (
        SELECT key, value FROM json_each(poll_responses.sampling, '$.sources')
        EXCEPT SELECT key, value FROM json_each(excluded.sampling, '$.sources')
      )
    )
    RETURNING 1 AS accepted
  `).bind(receipt, policy || '', JSON.stringify(ratings), month, sampling ? JSON.stringify(sampling) : null, receipt, receipt).first();
  if (saved) return saved;
  // A retry or stale write is a no-op, not a conflict that should create a new ballot.
  const prior = await db.prepare("SELECT json_extract(sampling, '$.revision') AS revision FROM poll_responses WHERE receipt=?")
    .bind(receipt).first();
  if (!prior) return null;
  return sampling && sampling.revision <= prior.revision ? {accepted:1} : {invalid:true};
}

function disclosure(n, threshold) {
  if (n === 0) return {state:'empty', n:0};
  if (n < threshold) return {state:'suppressed', n};
  return {state:'available', n};
}

function summary(counts, threshold) {
  const size = Object.values(counts).reduce((total, count) => total + count, 0);
  const result = disclosure(size, threshold);
  return {...result, counts:result.state === 'available' ? counts : null};
}

const zeroes = keys => Object.fromEntries(keys.map(key => [key, 0]));

export async function pollResults(db, ids) {
  const threshold = 5;
  const [answers, total, policies] = await db.batch([
    db.prepare(`
      SELECT j.key AS skill, j.value AS answer, count(*) AS ballots
      FROM poll_responses AS r, json_each(r.ratings) AS j
      GROUP BY j.key, j.value
    `),
    db.prepare('SELECT count(*) AS n, min(collection_month) AS first, max(collection_month) AS last FROM poll_responses'),
    db.prepare("SELECT policy, count(*) AS ballots FROM poll_responses WHERE policy != '' GROUP BY policy")
  ]);
  const tallies = Object.fromEntries(ids.map(id => [id, {
    usage:{yes:0, no:0}, notRecent:0, outcome:zeroes(pollOutcomes), reason:zeroes(pollReasons)
  }]));
  for (const {skill, answer, ballots} of answers.results) {
    const tally = tallies[skill];
    if (!tally) continue;
    const {used, outcome, reason} = JSON.parse(answer);
    if (used === 'not-recent') { tally.notRecent += ballots; continue; }
    tally.usage[used] += ballots;
    if (outcome) tally.outcome[outcome] += ballots;
    if (reason) tally.reason[reason] += ballots;
  }
  const skills = {};
  for (const [id, tally] of Object.entries(tallies)) {
    const usage = summary(tally.usage, threshold);
    // Even the presence of a follow-up reveals a Yes or No. Mask both branches
    // identically until the parent split is public, including when a branch is empty.
    const followUp = counts => usage.state === 'suppressed'
      ? {state:'suppressed', n:null, counts:null} : summary(counts, threshold);
    const notRecent = usage.state === 'available' ? {state:'available', n:tally.notRecent} :
      tally.notRecent === 0 && usage.state === 'empty' ? {state:'empty', n:0} : {state:'suppressed', n:null};
    skills[id] = {...usage, outcome:followUp(tally.outcome), reason:followUp(tally.reason), notRecent};
  }
  const cohort = total.results[0];
  const submissions = disclosure(cohort.n, threshold);
  const collectionPeriod = submissions.state === 'available' ? {first:cohort.first, last:cohort.last} : {first:null, last:null};
  const policyCounts = zeroes(pollPolicies);
  for (const {policy, ballots} of policies.results) if (Object.hasOwn(policyCounts, policy)) policyCounts[policy] = ballots;
  return {version:4, threshold, submissions, collectionPeriod, skills, policy:summary(policyCounts, threshold)};
}
