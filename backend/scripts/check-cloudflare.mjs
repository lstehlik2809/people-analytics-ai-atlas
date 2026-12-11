import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const deployment = await readFile(process.argv[2], 'utf8');
const api = deployment.match(/https:\/\/people-analytics-ai-atlas-survey\.[a-z0-9-]+\.workers\.dev\b/)?.[0];
assert.ok(api, 'Wrangler did not report a workers.dev URL.');
const origin = 'https://lstehlik2809.github.io';
const skill = 'write-analysis-code';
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

const resultsPath = 'results?version=3';
async function waitForDeployment() {
  // An edge can briefly serve the preceding instrument after Wrangler reports success.
  for (let attempt = 1; attempt <= 5; attempt++) {
    try { return await request(resultsPath); }
    catch (error) {
      if (attempt === 5 || error.actual !== 400) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt * 1200));
    }
  }
}
const before = await waitForDeployment();
assert.equal(before.version,3);
assert.equal(before.threshold,10);
const answer = {cases:5, assisted:2, review:'some'};
const ballot = {version:3, submissionId, ratings:{[skill]:answer}};
const whereReceipt = `WHERE receipt = '${receipt}'`;
const cleanupSql = 'DELETE FROM case_responses ' + whereReceipt;
const cli = ['--yes', 'wrangler@4', 'd1', 'execute', 'DB', '--remote', '--config', 'wrangler.deploy.json'];
function queryRow(sql) {
  const output = execFileSync('npx', [...cli, '--json', '--command', sql], {encoding:'utf8'});
  return JSON.parse(output)[0].results[0];
}

// Keep the one-record recovery command in the deployment log in case the runner is interrupted.
console.log('Deployment test cleanup SQL:', cleanupSql);
try {
  const post = () => request('responses', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(ballot)
  });
  if (process.env.VERIFY_PUBLISHED_FORM === 'true') {
    const {checkPagesVote} = await import('./check-pages-vote.mjs');
    await checkPagesVote(api, ballot);
  } else {
    assert.deepEqual(await post(), {ok:true});
  }
  assert.deepEqual(await post(), {ok:true});
  // Confirm only this smoke ballot. This also verifies a real write when public cohorts are withheld.
  const stored = queryRow('SELECT ratings, collection_month FROM case_responses ' + whereReceipt);
  assert.deepEqual(JSON.parse(stored.ratings), ballot.ratings);
  assert.match(stored.collection_month, /^\d{4}-\d{2}$/);
  const after = await request(resultsPath);
  const observed = after.skills[skill];
  if (observed.state === 'available') {
    assert.ok(observed.n >= 10);
    // 2/5 is in the 25% to below 50% band.
    assert.ok(observed.counts[2] >= (before.skills[skill].counts?.[2] ?? 0) + 1);
  } else {
    assert.equal(observed.state, 'suppressed');
    assert.equal(observed.n,null);
    assert.equal(observed.counts,null);
  }
  const filtered = await request(resultsPath + '&teamSize=1');
  assert.equal(filtered.threshold,20);
  assert.equal((await request('results?version=2')).version,2);
  assert.ok(!Object.hasOwn(await request('results'), 'collectionPeriod'));
  console.log('Verified the v3 cases and review answer in D1, anonymous results and both earlier questionnaire versions.');
} finally {
  execFileSync('npx', [...cli, '--command', cleanupSql], {stdio:'inherit'});
  assert.equal(queryRow('SELECT count(*) AS remaining FROM case_responses ' + whereReceipt).remaining,0);
  console.log('Removed this test ballot and verified its absence from D1.');
}
