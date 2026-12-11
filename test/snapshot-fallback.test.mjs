import assert from 'node:assert/strict';
import test from 'node:test';
import {fetchAtlasResults} from '../survey-data.js';

const publicData = {version: 4, threshold: 10, skills: {}, submissions: {state: 'empty', n: 0}};
const snapshot = {version: 4, capturedAt: '2026-12-11T08:00:00Z', data: publicData};

test('an unreachable API can use the dated public snapshot', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async url => {
    if (url === 'results-snapshot.json') return Response.json(snapshot);
    throw new TypeError('Network unavailable');
  });
  assert.deepEqual(await fetchAtlasResults('https://example.test/api'), {data: publicData, source: 'snapshot', capturedAt: snapshot.capturedAt});
  assert.equal(mock.mock.callCount(), 2);
});

test('an API still serving an earlier questionnaire falls back to the snapshot, never to its data', async t => {
  const older = {...publicData, version: 3};
  t.mock.method(globalThis, 'fetch', async url => Response.json(url === 'results-snapshot.json' ? snapshot : older));
  assert.equal((await fetchAtlasResults('https://example.test/api')).source, 'snapshot');
});

test('a snapshot from an earlier questionnaire is not shown', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    if (url === 'results-snapshot.json') return Response.json({...snapshot, version: 3, data: {...publicData, version: 3}});
    throw new TypeError('Network unavailable');
  });
  await assert.rejects(() => fetchAtlasResults('https://example.test/api'));
});
