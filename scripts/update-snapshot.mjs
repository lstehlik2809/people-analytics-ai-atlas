import assert from 'node:assert/strict';
import {readFile, rename, writeFile} from 'node:fs/promises';
import {surveyApi, pollVersion} from '../survey-data.js';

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
assert.equal(live.threshold, 10);
const {areas} = JSON.parse(await readFile(new URL('../evidence.json', import.meta.url), 'utf8'));
const ids = areas.flatMap(area => area.skills.map(skill => skill.id));
assert.deepEqual(Object.keys(live.skills).sort(), [...ids].sort());

function publicCell(cell, keys) {
  assert.ok(['empty', 'suppressed', 'available'].includes(cell.state));
  if (cell.state !== 'available') {
    assert.equal(cell.n, cell.state === 'empty' ? 0 : null);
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
  return [id, {...publicCell(item, ['yes', 'no']), outcome: publicCell(item.outcome, outcomes),
    reason: publicCell(item.reason, reasons), notRecent: publicCell(item.notRecent)}];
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
const data = {version: pollVersion, threshold: 10, submissions, collectionPeriod: {first, last}, skills, policy};
const capturedAt = new Date().toISOString();
const file = new URL('../results-snapshot.json', import.meta.url);
const temp = new URL('../results-snapshot.tmp', import.meta.url);
await writeFile(temp, JSON.stringify({version: pollVersion, capturedAt, data}) + '\n');
await rename(temp, file);
console.log('Saved the public aggregate for ' + ids.length + ' skills as of ' + capturedAt);
