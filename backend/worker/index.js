import {caseSkillIds, caseRatings, insertCaseBallot, caseResults} from './case-survey.js';
import {pollRatings, pollPolicies, savePollBallot, pollResults} from './poll-survey.js';

const skillIds = [
  'frame-decisions', 'design-measures', 'prioritize-work',
  'query-hr-data', 'harmonize-jobs', 'validate-data',
  'design-surveys', 'code-comments', 'interpret-feedback',
  'forecast-demand', 'evaluate-selection', 'estimate-impact',
  'build-charts', 'write-briefs', 'support-adoption',
  'audit-fairness', 'protect-privacy', 'monitor-ai'
];

const currentSkills = caseSkillIds(skillIds);

const profiles = {
  teamSize: ['1', '2-5', '6-15', '16+'],
  companySize: ['<250', '250-999', '1000-9999', '10000+'],
  hq: ['africa', 'asia', 'europe', 'latin-america-caribbean', 'north-america', 'oceania', 'distributed']
};
const maxBytes = 2500;
const reviewLevels = ['none', 'some', 'all'];
const allowedFields = new Set(['version', 'submissionId', 'ratings', 'review', 'policy', ...Object.keys(profiles)]);
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};
const response = (body, status = 200) => Response.json(body, { status, headers: cors });
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function validProfile(fields) {
  return Object.entries(profiles).every(([key, choices]) =>
    fields[key] === undefined || fields[key] === '' || choices.includes(fields[key]));
}

async function submit(request, db) {
  if (Number(request.headers.get('Content-Length')) > maxBytes)
    return response({error: 'Response too large.'}, 413);
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))
    return response({error: 'Use JSON.'}, 415);
  const reader = request.body?.getReader();
  if (!reader) return response({error: 'Missing response.'}, 400);
  const decoder = new TextDecoder();
  let length = 0;
  let body = '';
  for (;;) {
    const {value, done} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maxBytes) {
      await reader.cancel();
      return response({error: 'Response too large.'}, 413);
    }
    body += decoder.decode(value, {stream:true});
  }
  let ballot;
  try { ballot = JSON.parse(body + decoder.decode()); }
  catch { return response({error: 'Invalid JSON.'}, 400); }
  if (!object(ballot)) return response({error:'Invalid response.'}, 400);
  const version = ballot.version === undefined ? 1 : ballot.version;
  const review = ballot.review === '' ? null : ballot.review ?? null;
  const profileKeys = Object.keys(profiles).filter(key => Object.hasOwn(ballot, key));
  if (![1, 2, 3, 4].includes(version) || (version !== 2 && Object.hasOwn(ballot, 'review')) ||
      (version === 4 ? profileKeys.length > 0 : Object.hasOwn(ballot, 'policy')) ||
      (version === 4 && ballot.policy !== undefined && ballot.policy !== '' && !pollPolicies.includes(ballot.policy)) ||
      Object.keys(ballot).some(key => !allowedFields.has(key)) ||
      typeof ballot.submissionId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ballot.submissionId) ||
      !validProfile(ballot) || !object(ballot.ratings) || !Object.keys(ballot.ratings).length) {
    return response({error: 'Choose a valid rating and optional profile values.'}, 400);
  }
  const normalized = version === 3 ? caseRatings(ballot.ratings, currentSkills)
    : version === 4 ? pollRatings(ballot.ratings, currentSkills) : null;
  if (version >= 3 ? !normalized || !Object.keys(normalized).length : !Object.entries(ballot.ratings).every(([id, value]) =>
      skillIds.includes(id) && Number.isInteger(value) && value >= 1 && value <= 5)) {
    return response({error:'Invalid skill answer for this questionnaire.'}, 400);
  }
  if (review !== null &&
      (!reviewLevels.includes(review) || !Object.values(ballot.ratings).some(value => value > 1))) {
    return response({error:'Review applies to AI-assisted work rated above never.'}, 400);
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ballot.submissionId.toLowerCase()));
  const receipt = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const month = new Date().toISOString().slice(0, 7);
  if (version === 4) {
    const row = await savePollBallot(db, receipt, normalized, ballot.policy, month);
    return row ? response({ok:true}) : response({error:'This receipt belongs to an earlier questionnaire.'}, 409);
  }
  const row = version === 3
    ? await insertCaseBallot(db, receipt, ballot, normalized, month)
    : await insertLegacyBallot(db, receipt, ballot, version, review, month);
  return row ? response({ok:true}) : response({error:'This response has already been submitted with different answers.'}, 409);
}

async function insertLegacyBallot(db, receipt, ballot, version, review, month) {
  const ratings = JSON.stringify(Object.fromEntries(skillIds.filter(id => id in ballot.ratings).map(id => [id, ballot.ratings[id]])));
  // A replay of the same request succeeds. Reusing the receipt with different answers cannot replace a ballot.
  return db.prepare(`
    INSERT INTO responses (receipt, teamSize, companySize, hq, ratings, survey_version, review, collection_month)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM case_responses WHERE receipt = ?)
      AND NOT EXISTS (SELECT 1 FROM poll_responses WHERE receipt = ?)
    ON CONFLICT(receipt) DO UPDATE SET receipt=excluded.receipt
    WHERE responses.ratings=excluded.ratings AND responses.teamSize=excluded.teamSize
      AND responses.companySize=excluded.companySize AND responses.hq=excluded.hq
      AND responses.survey_version=excluded.survey_version AND responses.review IS excluded.review
    RETURNING 1 AS accepted
  `).bind(receipt, ballot.teamSize || '', ballot.companySize || '', ballot.hq || '', ratings,
    version, review, version === 2 ? month : null, receipt, receipt).first();
}

async function results(params, db) {
  const {version = '1', ...filters} = Object.fromEntries(params);
  if (version === '4') {
    if (Object.keys(filters).length) return response({error:'The quick poll has no result filters.'}, 400);
    return response(await pollResults(db, currentSkills));
  }
  if (!['1', '2', '3'].includes(version) || Object.keys(filters).some(key => !Object.hasOwn(profiles, key)) || !validProfile(filters))
    return response({error: 'Invalid survey version or result filter.'}, 400);
  const entries = Object.entries(filters).filter(([, value]) => value);
  if (version === '3') return response(await caseResults(db, entries, currentSkills));
  const threshold = entries.length ? 5 : 1;
  const conditions = ['r.survey_version = ?', ...entries.map(([key]) => 'r.' + key + ' = ?')];
  const where = 'WHERE ' + conditions.join(' AND ');
  const values = [Number(version), ...entries.map(([, value]) => value)];
  const distribution = db.prepare(`
    SELECT j.key AS skill, j.value AS rating, count(*) AS votes
    FROM responses AS r, json_each(r.ratings) AS j
    ${where}
    GROUP BY j.key, j.value
  `).bind(...values);
  const queries = [distribution];
  if (version === '2') {
    // Count each ballot once, even when the respondent rated several skills.
    queries.push(db.prepare(`
      SELECT count(*) AS submissions, min(collection_month) AS first, max(collection_month) AS last,
             count(review) AS reviewed, count(*) FILTER (WHERE review = 'none') AS none,
             count(*) FILTER (WHERE review = 'some') AS some, count(*) FILTER (WHERE review = 'all') AS all_count
      FROM responses AS r ${where}
    `).bind(...values));
  }
  const [scores, summary] = await db.batch(queries);
  const rows = scores.results;
  const skills = {};
  for (const id of skillIds) skills[id] = {state:'empty', n:0, counts:[0,0,0,0,0]};
  for (const {skill, rating, votes} of rows) {
    if (!Object.hasOwn(skills, skill)) continue;
    skills[skill].n += votes;
    skills[skill].counts[rating-1] = votes;
  }
  for (const item of Object.values(skills)) {
    if (item.n >= threshold) item.state = 'available';
    else {
      item.counts = null;
      if (item.n) { item.state = 'suppressed'; item.n = null; }
    }
  }
  if (version === '1') return response({threshold, skills});
  const cohort = summary.results[0];
  const collectionPeriod = cohort.submissions >= threshold
    ? {first:cohort.first, last:cohort.last}
    : {first:null, last:null};
  let review = {state:'empty', n:0, counts:null};
  if (cohort.reviewed >= 5) {
    review = {state:'available', n:cohort.reviewed, counts:{none:cohort.none, some:cohort.some, all:cohort.all_count}};
  } else if (cohort.reviewed > 0) {
    review = {state:'suppressed', n:null, counts:null};
  }
  return response({version:2, threshold, skills, collectionPeriod, review});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!['/api/responses', '/api/results'].includes(url.pathname)) {
      if (request.method === 'GET' && url.pathname === '/')
        return response({service:'People Analytics AI Atlas survey', results:'/api/results'});
      return response({error:'Unknown route.'}, 404);
    }
    if (request.method === 'OPTIONS') return new Response(null, {status:204, headers:cors});
    try {
      if (request.method === 'GET' && url.pathname === '/api/results')
        return await results(url.searchParams, env.DB);
      if (request.method === 'POST' && url.pathname === '/api/responses') {
        const {success} = await env.SURVEY_WRITE_LIMIT.limit({key:'public-survey-writes'});
        if (!success) {
          return Response.json({error:'Too many submissions. Please retry in one minute.'},
            {status:429, headers:{...cors, 'Retry-After':'60'}});
        }
        return await submit(request, env.DB);
      }
      return response({error:'Unsupported method.'}, 405);
    } catch { return response({error:'Survey storage is temporarily unavailable.'}, 503); }
  }
};
