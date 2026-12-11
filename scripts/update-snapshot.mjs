import assert from 'node:assert/strict';
import {readFile, rename, writeFile} from 'node:fs/promises';
import {surveyApi} from '../survey-data.js';

// Only the public, unfiltered aggregate can be published on Pages.
const response = await fetch(surveyApi + '/results?version=3', {signal: AbortSignal.timeout(20000)});
assert.equal(response.status, 200);
const live = await response.json();
assert.equal(live.version, 3);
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
  assert.ok(Number.isSafeInteger(cell.n) && cell.n >= live.threshold);
  if (!keys) return {state: cell.state, n: cell.n};
  const counts = keys.map(key => cell.counts[key]);
  assert.ok(counts.every(n => Number.isSafeInteger(n) && n >= 0));
  assert.equal(counts.reduce((sum, n) => sum + n, 0), cell.n);
  return {state: cell.state, n: cell.n, counts: typeof keys[0] === 'number' ? counts : Object.fromEntries(keys.map((key, i) => [key, counts[i]]))};
}

const skills = Object.fromEntries(ids.map(id => {
  const item = live.skills[id];
  assert.ok(!(item.state === 'suppressed' && item.participation.state === 'available'),
    'Participation would reveal the withheld denominator for ' + id);
  return [id, {...publicCell(item, [0, 1, 2, 3, 4]),
    review: publicCell(item.review, ['none', 'some', 'all']),
    participation: publicCell(item.participation, ['eligible', 'no-cases', 'unsure'])}];
}));
const submissions = publicCell(live.submissions);
const {first, last} = live.collectionPeriod;
if (submissions.state === 'available') {
  for (const month of [first, last]) assert.match(month, /^\d{4}-(0[1-9]|1[0-2])$/);
  assert.ok(last >= first);
} else {
  assert.equal(first, null);
  assert.equal(last, null);
}
const data = {version: 3, threshold: 10, submissions, collectionPeriod: {first, last}, skills};
const capturedAt = new Date().toISOString();
const file = new URL('../results-snapshot.json', import.meta.url);
const temp = new URL('../results-snapshot.tmp', import.meta.url);
await writeFile(temp, JSON.stringify({version: 3, capturedAt, data}) + '\n');
await rename(temp, file);
console.log('Saved the public aggregate for ' + ids.length + ' skills as of ' + capturedAt);
