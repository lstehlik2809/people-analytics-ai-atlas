import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const deployment = await readFile(process.argv[2], 'utf8');
const api = deployment.match(/https:\/\/people-analytics-ai-atlas-survey\.[a-z0-9-]+\.workers\.dev\b/)?.[0];
assert.ok(api, 'Wrangler did not report a workers.dev URL.');
const origin = 'https://lstehlik2809.github.io';
const skill = 'frame-decisions';
const submissionId = randomUUID();
const receipt = createHash('sha256').update(submissionId).digest('hex');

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

const resultsPath = 'results?version=2';
const before = await request(resultsPath);
assert.equal(before.version, 2);
assert.equal(before.threshold, 1);
const monthPattern = /^\d{4}-(0[1-9]|1[012])$/;
const ballot = {version:2, submissionId, ratings:{[skill]:4}, review:'some'};
const cleanupSql = `DELETE FROM responses WHERE receipt = '${receipt}' AND survey_version = 2`;
// Persist the exact deletion command in the deployment log for recovery after a runner interruption.
console.log('Deployment test cleanup SQL:', cleanupSql);
try {
  const post = () => request('responses', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(ballot)
  });
  if (process.env.VERIFY_PUBLISHED_FORM === 'true') {
    const {checkPagesVote} = await import('./check-pages-vote.mjs');
    await checkPagesVote(api, ballot, before);
  } else {
    assert.deepEqual(await post(), {ok:true});
  }
  assert.deepEqual(await post(), {ok:true});
  const after = await request(resultsPath);
  const oldCount = before.skills[skill].counts?.[3] ?? 0;
  // Real visitors can submit concurrently with the smoke check.
  assert.ok(after.skills[skill].counts[3] >= oldCount + 1);
  assert.match(after.collectionPeriod.first, monthPattern);
  assert.match(after.collectionPeriod.last, monthPattern);
  assert.ok(['suppressed','available'].includes(after.review.state));
  const filtered = await request(resultsPath + '&teamSize=1');
  assert.equal(filtered.threshold, 5);
  assert.ok(!Object.hasOwn(await request('results'), 'collectionPeriod'));
  console.log('The live API accepted a v2 ballot and its retry, and served both instrument versions.');
} finally {
  // Scope cleanup to this one private retry receipt. Unrelated ballots can arrive throughout.
  const cli = ['--yes', 'wrangler@4', 'd1', 'execute', 'DB', '--remote', '--config', 'wrangler.deploy.json'];
  execFileSync('npx', [...cli, '--command', cleanupSql], {stdio:'inherit'});
  const check = `SELECT count(*) AS remaining FROM responses WHERE receipt = '${receipt}' AND survey_version = 2`;
  const result = JSON.parse(execFileSync('npx', [...cli, '--json', '--command', check], {encoding:'utf8'}));
  assert.equal(result[0].results[0].remaining, 0);
  console.log('Verified removal of the deployment test ballot in D1.');
}
