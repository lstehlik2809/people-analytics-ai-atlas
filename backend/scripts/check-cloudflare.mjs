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

const before = (await request('results')).skills[skill];
try {
  assert.deepEqual(await request('responses', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({submissionId, ratings: {[skill]: 4}})
  }), {ok: true});
  const after = (await request('results')).skills[skill];
  const expected = [...(before.counts ?? [0, 0, 0, 0, 0])];
  expected[3]++;
  assert.equal(after.n, before.n + 1);
  assert.deepEqual(after.counts, expected);
  console.log('The live API accepted the test ballot and returned its updated distribution.');
} finally {
  execFileSync('npx', ['--yes', 'wrangler@4', 'd1', 'execute', 'DB', '--remote',
    '--config', 'wrangler.deploy.json', '--command', `DELETE FROM responses WHERE receipt = '${receipt}'`],
    {stdio: 'inherit'});
  assert.deepEqual((await request('results')).skills[skill], before);
  console.log('Removed the test ballot and verified the original distribution.');
}
