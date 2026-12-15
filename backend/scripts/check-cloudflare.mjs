import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { legacySkills, caseSkills, pollSkills } from '../worker/skills.js';

const deployment = await readFile(process.argv[2], 'utf8');
const api = deployment.match(/https:\/\/people-analytics-ai-atlas-survey\.[a-z0-9-]+\.workers\.dev\b/)?.[0];
assert.ok(api, 'Wrangler did not report a workers.dev URL.');
const origin = 'https://lstehlik2809.github.io';

async function request(path, options = {}) {
  const response = await fetch(api + '/api/' + path, {
    ...options,
    headers: {Origin: origin, ...options.headers},
    signal: AbortSignal.timeout(15000)
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  return response.json();
}

const resultsPath = 'results?version=4';
async function waitForDeployment() {
  // An edge may still serve the preceding skill list under the same poll version.
  for (let attempt = 1; attempt <= 5; attempt++) {
    const data = await request(resultsPath);
    if (data.threshold === 5 && pollSkills.every(id => Object.hasOwn(data.skills, id))) return data;
    if (attempt === 5) throw new Error('The deployed Worker has the wrong quick-poll threshold or is missing skills.');
    await new Promise(resolve => setTimeout(resolve, attempt * 1200));
  }
}
const before = await waitForDeployment();
assert.equal(before.version,4);
assert.equal(before.threshold,5);
assert.deepEqual(Object.keys(before.skills).sort(), [...pollSkills].sort());
for (const [version, skills] of [[1, legacySkills], [2, legacySkills], [3, caseSkills]]) {
  const historical = await request('results?version=' + version);
  if (version > 1) assert.equal(historical.version, version);
  assert.deepEqual(Object.keys(historical.skills).sort(), [...skills].sort());
}
console.log('Verified all ' + pollSkills.length + ' quick-poll skills and the three earlier questionnaires.');

// An ordinary deployment must not add even a temporary answer to the public poll.
if (process.env.VERIFY_PUBLISHED_FORM !== 'true') process.exit(0);

const {checkPagesVote} = await import('./check-pages-vote.mjs');
const skill = 'write-analysis-code';
const submissionId = randomUUID();
const receipt = createHash('sha256').update(submissionId).digest('hex');
const ballot = {version:4, submissionId, ratings:{[skill]:{used:'yes', outcome:'substantial-fixes'}}};
const whereReceipt = `WHERE receipt = '${receipt}'`;
const cleanupSql = 'DELETE FROM poll_responses ' + whereReceipt;
const cli = ['--yes', 'wrangler@4', 'd1', 'execute', 'DB', '--remote', '--config', 'wrangler.deploy.json'];
function queryRow(sql) {
  const output = execFileSync('npx', [...cli, '--json', '--command', sql], {encoding:'utf8'});
  return JSON.parse(output)[0].results[0];
}

// Keep the one-record recovery command in the deployment log in case the runner is interrupted.
console.log('Deployment test cleanup SQL:', cleanupSql);
try {
  const sent = await checkPagesVote(api, ballot);
  const post = () => request('responses', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(sent)
  });
  // A visit resends its whole ballot, so a repeat is accepted and replaces nothing else.
  assert.deepEqual(await post(), {ok:true});
  const stored = queryRow('SELECT ratings, policy, collection_month, sampling FROM poll_responses ' + whereReceipt);
  assert.deepEqual(JSON.parse(stored.ratings), ballot.ratings);
  assert.deepEqual(JSON.parse(stored.sampling).assigned, sent.sampling.assigned);
  assert.equal(stored.policy, '');
  assert.match(stored.collection_month, /^\d{4}-\d{2}$/);
  const after = await request(resultsPath);
  const observed = after.skills[skill];
  if (observed.state === 'available') {
    assert.ok(observed.n >= 5);
    assert.ok(observed.counts.yes >= (before.skills[skill].counts?.yes ?? 0) + 1);
  } else {
    assert.equal(observed.state, 'suppressed');
    assert.ok(observed.n > 0 && observed.n < 5);
    assert.equal(observed.counts,null);
  }
  console.log('Verified the quick-poll answer in D1 and anonymous results.');
} finally {
  execFileSync('npx', [...cli, '--command', cleanupSql], {stdio:'inherit'});
  assert.equal(queryRow('SELECT count(*) AS remaining FROM poll_responses ' + whereReceipt).remaining,0);
  console.log('Removed this test ballot and verified its absence from D1.');
}
