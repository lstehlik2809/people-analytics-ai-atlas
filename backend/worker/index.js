const skillIds = [
  'frame-decisions', 'design-measures', 'prioritize-work',
  'query-hr-data', 'harmonize-jobs', 'validate-data',
  'design-surveys', 'code-comments', 'interpret-feedback',
  'forecast-demand', 'evaluate-selection', 'estimate-impact',
  'build-charts', 'write-briefs', 'support-adoption',
  'audit-fairness', 'protect-privacy', 'monitor-ai'
];

const profiles = {
  teamSize: ['1', '2-5', '6-15', '16+'],
  companySize: ['<250', '250-999', '1000-9999', '10000+'],
  hq: ['africa', 'asia', 'europe', 'latin-america-caribbean', 'north-america', 'oceania', 'distributed']
};
const maxBytes = 2500;
const allowedFields = new Set(['submissionId', 'ratings', ...Object.keys(profiles)]);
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
  if (!object(ballot) || Object.keys(ballot).some(key => !allowedFields.has(key)) ||
      typeof ballot.submissionId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ballot.submissionId) ||
      !validProfile(ballot) || !object(ballot.ratings) || !Object.keys(ballot.ratings).length ||
      !Object.entries(ballot.ratings).every(([id, value]) => skillIds.includes(id) &&
        Number.isInteger(value) && value >= 1 && value <= 5)) {
    return response({error: 'Choose a valid rating and optional profile values.'}, 400);
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ballot.submissionId.toLowerCase()));
  const receipt = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const ratings = JSON.stringify(Object.fromEntries(skillIds.filter(id => id in ballot.ratings).map(id => [id, ballot.ratings[id]])));
  // A replay of the same request succeeds. Reusing the receipt with different answers cannot replace a ballot.
  const row = await db.prepare(`
    INSERT INTO responses (receipt, teamSize, companySize, hq, ratings) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(receipt) DO UPDATE SET receipt=excluded.receipt
    WHERE responses.ratings=excluded.ratings AND responses.teamSize=excluded.teamSize
      AND responses.companySize=excluded.companySize AND responses.hq=excluded.hq RETURNING 1 AS accepted
  `).bind(receipt, ballot.teamSize || '', ballot.companySize || '', ballot.hq || '', ratings).first();
  return row ? response({ok:true}) : response({error:'This response has already been submitted with different answers.'}, 409);
}

async function results(params, db) {
  const filters = Object.fromEntries(params);
  if (Object.keys(filters).some(key => !Object.hasOwn(profiles, key)) || !validProfile(filters))
    return response({error: 'Invalid result filter.'}, 400);
  const entries = Object.entries(filters).filter(([, value]) => value);
  const threshold = entries.length ? 5 : 1;
  const where = entries.length ? 'WHERE ' + entries.map(([key]) => 'r.' + key + ' = ?').join(' AND ') : '';
  const query = db.prepare(`
    SELECT j.key AS skill, j.value AS rating, count(*) AS votes
    FROM responses AS r, json_each(r.ratings) AS j
    ${where}
    GROUP BY j.key, j.value
  `);
  const {results: rows} = await (entries.length ? query.bind(...entries.map(([, value]) => value)) : query).all();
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
  return response({threshold, skills});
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
      if (request.method === 'POST' && url.pathname === '/api/responses')
        return await submit(request, env.DB);
      return response({error:'Unsupported method.'}, 405);
    } catch { return response({error:'Survey storage is temporarily unavailable.'}, 503); }
  }
};
