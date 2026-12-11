import assert from 'node:assert/strict';
import test from 'node:test';
import {fetchAtlasResults} from '../survey-data.js';

const publicData = {version: 3, threshold: 10, skills: {}, submissions: {state: 'empty', n: 0}};
const snapshot = {version: 3, capturedAt: '2026-12-11T08:00:00Z', data: publicData};

test('an unreachable API can use the dated, unfiltered public snapshot', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async url => {
    if (url === 'results-snapshot.json') return Response.json(snapshot);
    throw new TypeError('Network unavailable');
  });
  assert.deepEqual(await fetchAtlasResults('https://example.test/api', {}), {data: publicData, source: 'snapshot', capturedAt: snapshot.capturedAt});
  assert.equal(mock.mock.callCount(), 2);
});

test('filtered results never fall back to another population, including on an incompatible live response', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json(publicData));
  await assert.rejects(() => fetchAtlasResults('https://example.test/api', {hq: 'europe'}));
  assert.equal(mock.mock.callCount(), 1);
});
