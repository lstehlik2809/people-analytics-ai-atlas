const statuses = ['no-cases', 'unsure'];
const reviewLevels = ['none', 'some', 'all'];
const caseFields = ['cases', 'assisted', 'review'];

export function caseSkillIds(legacySkills) {
  return [...legacySkills, 'write-analysis-code', 'synthesize-research', 'analyze-interviews', 'document-data'];
}

// Return a canonical object so key order does not affect a retry.
function normalizeAnswer(answer) {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return null;
  const keys = Object.keys(answer);
  if (Object.hasOwn(answer, 'status')) {
    return keys.length === 1 && statuses.includes(answer.status) ? {status:answer.status} : null;
  }
  const {cases, assisted, review} = answer;
  if (keys.some(key => !caseFields.includes(key)) ||
      !Number.isInteger(cases) || cases < 1 || cases > 5 ||
      !Number.isInteger(assisted) || assisted < 0 || assisted > cases) return null;
  if (Object.hasOwn(answer, 'review')) {
    if (!reviewLevels.includes(review) || assisted === 0 || (review === 'some' && assisted < 2)) return null;
    return {cases, assisted, review};
  }
  return {cases, assisted};
}

export function caseRatings(ratings, skills) {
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

export async function insertCaseBallot(db, receipt, ballot, ratings, month) {
  // Both instruments check the other table in the same D1 write statement.
  // An existing receipt cannot acquire a second meaning after a questionnaire change.
  return db.prepare(`
    INSERT INTO case_responses (receipt, teamSize, companySize, hq, ratings, collection_month)
    SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM responses WHERE receipt = ?)
      AND NOT EXISTS (SELECT 1 FROM poll_responses WHERE receipt = ?)
    ON CONFLICT(receipt) DO UPDATE SET receipt=excluded.receipt
    WHERE case_responses.ratings=excluded.ratings AND case_responses.teamSize=excluded.teamSize
      AND case_responses.companySize=excluded.companySize AND case_responses.hq=excluded.hq
    RETURNING 1 AS accepted
  `).bind(receipt, ballot.teamSize || '', ballot.companySize || '', ballot.hq || '',
    JSON.stringify(ratings), month, receipt, receipt).first();
}

function disclosure(n, threshold) {
  if (n === 0) return {state:'empty', n:0};
  if (n < threshold) return {state:'suppressed', n:null};
  return {state:'available', n};
}

function summary(counts, threshold) {
  const size = Object.values(counts).reduce((total, count) => total + count, 0);
  const result = disclosure(size, threshold);
  return {...result, counts:result.state === 'available' ? counts : null};
}

function caseBand(assisted, cases) {
  if (assisted === 0) return 0;
  // Integer comparisons keep exact quarter boundaries in the upper band.
  if (4 * assisted < cases) return 1;
  if (2 * assisted < cases) return 2;
  if (4 * assisted < 3 * cases) return 3;
  return 4;
}

export async function caseResults(db, entries, ids) {
  const threshold = entries.length ? 20 : 10;
  const where = entries.length ? 'WHERE ' + entries.map(([key]) => 'r.' + key + ' = ?').join(' AND ') : '';
  const values = entries.map(([, value]) => value);
  const prepare = sql => {
    const statement = db.prepare(sql);
    return values.length ? statement.bind(...values) : statement;
  };
  const [distributions, total] = await db.batch([
    prepare(`
      SELECT j.key AS skill, j.value AS answer, count(*) AS ballots
      FROM case_responses AS r, json_each(r.ratings) AS j
      ${where}
      GROUP BY j.key, j.value
    `),
    prepare(`
      SELECT count(*) AS n, min(collection_month) AS first, max(collection_month) AS last
      FROM case_responses AS r ${where}
    `)
  ]);
  const cohort = total.results[0];
  const submissions = disclosure(cohort.n, threshold);
  const collectionPeriod = submissions.state === 'available'
    ? {first:cohort.first, last:cohort.last} : {first:null, last:null};
  const tallies = Object.fromEntries(ids.map(id => [id, {
    counts:[0,0,0,0,0], review:{none:0, some:0, all:0}, participation:{eligible:0, 'no-cases':0, unsure:0}
  }]));
  for (const {skill, answer, ballots} of distributions.results) {
    const tally = tallies[skill];
    const {status, assisted, cases, review} = JSON.parse(answer);
    tally.participation[status || 'eligible'] += ballots;
    if (status) continue;
    tally.counts[caseBand(assisted, cases)] += ballots;
    if (review) tally.review[review] += ballots;
  }
  const skills = {};
  for (const [id, tally] of Object.entries(tallies)) {
    const usage = summary(tally.counts, threshold);
    let participation = summary(tally.participation, threshold);
    // The eligible participation cell equals the usage denominator.
    // Publishing the other cells could disclose this withheld count by subtraction.
    if (usage.state === 'suppressed' && participation.state === 'available') {
      participation = {state:'suppressed', n:null, counts:null};
    }
    skills[id] = {...usage, review:summary(tally.review, threshold), participation};
  }
  return {version:3, threshold, submissions, collectionPeriod, skills};
}
