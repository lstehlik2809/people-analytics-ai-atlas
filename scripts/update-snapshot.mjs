import assert from 'node:assert/strict';
import {readFile, rename, writeFile} from 'node:fs/promises';
import {surveyApi, pollVersion, unfilteredThreshold} from '../survey-data.js';

// Only the public, unfiltered aggregate can be published on Pages.
const response = await fetch(surveyApi + '/results?version=' + pollVersion, {signal: AbortSignal.timeout(20000)});
if (response.status === 400) {
  // The Worker is deployed by hand. Until it serves this questionnaire, keep the existing snapshot.
  console.log('The survey API does not serve version ' + pollVersion + ' yet. The snapshot is unchanged.');
  process.exit(0);
}
assert.equal(response.status, 200);
const live = await response.json();
assert.equal(live.version, pollVersion);
assert.equal(live.threshold, unfilteredThreshold);
const {areas} = JSON.parse(await readFile(new URL('../evidence.json', import.meta.url), 'utf8'));
const ids = areas.flatMap(area => area.skills.map(skill => skill.id));
assert.deepEqual(Object.keys(live.skills).sort(), [...ids].sort());

function publicCell(cell, keys, masked = false) {
  assert.ok(['empty', 'suppressed', 'available'].includes(cell.state));
  if (cell.state !== 'available') {
    if (cell.state === 'empty') assert.equal(cell.n, 0);
    else if (masked) assert.equal(cell.n, null);
    else assert.ok(Number.isSafeInteger(cell.n) && cell.n > 0 && cell.n < live.threshold);
    if (keys) assert.equal(cell.counts, null);
    return keys ? {state: cell.state, n: cell.n, counts: null} : {state: cell.state, n: cell.n};
  }
  assert.ok(Number.isSafeInteger(cell.n) && (keys ? cell.n >= live.threshold : cell.n >= 0));
  if (!keys) return {state: cell.state, n: cell.n};
  const counts = keys.map(key => cell.counts[key]);
  assert.ok(counts.every(n => Number.isSafeInteger(n) && n >= 0));
  assert.equal(counts.reduce((sum, n) => sum + n, 0), cell.n);
  return {state: cell.state, n: cell.n, counts: Object.fromEntries(keys.map((key, i) => [key, counts[i]]))};
}

const outcomes = ['light-edits', 'substantial-fixes', 'error-caught', 'not-usable'];
const reasons = ['not-allowed', 'not-useful', 'no-habit'];
const skills = Object.fromEntries(ids.map(id => {
  const item = live.skills[id];
  assert.ok(item.state === 'available' || item.notRecent.state !== 'available',
    'Recent inactivity would be published beside a withheld share for ' + id);
  const hidden = item.state === 'suppressed';
  if (hidden) {
    for (const branch of [item.outcome, item.reason, item.notRecent]) assert.equal(branch.state, 'suppressed');
  }
  return [id, {...publicCell(item, ['yes', 'no']), outcome: publicCell(item.outcome, outcomes, hidden),
    reason: publicCell(item.reason, reasons, hidden), notRecent: publicCell(item.notRecent, undefined, true)}];
}));
const submissions = publicCell(live.submissions);
assert.ok(submissions.state !== 'available' || submissions.n >= live.threshold);
const {first, last} = live.collectionPeriod;
if (submissions.state === 'available') {
  for (const month of [first, last]) assert.match(month, /^\d{4}-(0[1-9]|1[0-2])$/);
  assert.ok(last >= first);
} else {
  assert.equal(first, null);
  assert.equal(last, null);
}
const policy = publicCell(live.policy, ['yes', 'restricted', 'no', 'unsure']);
const data = {version: pollVersion, threshold: live.threshold, submissions, collectionPeriod: {first, last}, skills, policy};
const capturedAt = new Date().toISOString();
const file = new URL('../results-snapshot.json', import.meta.url);
const temp = new URL('../results-snapshot.tmp', import.meta.url);
await writeFile(temp, JSON.stringify({version: pollVersion, capturedAt, data}) + '\n');
await rename(temp, file);
console.log('Saved the public aggregate for ' + ids.length + ' skills as of ' + capturedAt);
