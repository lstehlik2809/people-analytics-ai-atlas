import assert from 'node:assert/strict';
import test from 'node:test';

const api = 'https://poll.example.test/api';
const key = 'atlas-quick-poll-v4';
const ballot = {submissionId: crypto.randomUUID(), ratings: {'write-briefs': {used: 'yes', outcome: 'light-edits'}}, policy: 'restricted'};

// Each module load represents a reload in the same tab, with only session storage retained.
async function reload() {
  const poll = await import('../poll.js?visit=' + crypto.randomUUID());
  poll.setPollApi(api);
  return poll;
}

function storedBallot(t, value) {
  const tab = new Map([[key, JSON.stringify(value)]]);
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', {configurable: true, value: {
    getItem: name => tab.get(name), setItem: (name, data) => tab.set(name, data)
  }});
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
    else delete globalThis.sessionStorage;
  });
  return () => JSON.parse(tab.get(key));
}

test('a reload resumes pending and interrupted saves with the same receipt and no local metadata', {timeout: 3000}, async t => {
  const stored = storedBallot(t, {...ballot, state: 'pending'});
  const response = Promise.withResolvers();
  const request = t.mock.method(globalThis, 'fetch', () => response.promise);
  const first = await reload();
  const pendingWrite = first.flushPendingPoll();
  assert.equal(stored().state, 'saving');
  first.flushPendingPoll();
  assert.equal(request.mock.callCount(), 1);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, api + '/responses');
  assert.equal(options.method, 'POST');
  assert.equal(options.keepalive, true);
  assert.equal(options.credentials, 'omit');
  assert.deepEqual(JSON.parse(options.body), {version: 4, ...ballot});
  const saved = new Promise(resolve => first.onPollSaved(resolve));
  response.resolve(Response.json({ok: true}));
  await pendingWrite;
  await saved;
  assert.equal(stored().state, 'saved');
  const again = await reload();
  assert.equal(again.getPollStatus(), 'saved');
  again.flushPendingPoll();
  assert.equal(request.mock.callCount(), 1);
});

test('an in-flight ballot resumes automatically and a legacy tab keeps its answers without replaying', {timeout: 3000}, async t => {
  const stored = storedBallot(t, {...ballot, state: 'saving'});
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ok: true}));
  const poll = await reload();
  const removed = t.mock.fn();
  const unsubscribe = poll.onPollSaved(removed);
  unsubscribe();
  await new Promise(resolve => poll.onPollSaved(resolve));
  assert.equal(removed.mock.callCount(), 0);
  assert.equal(stored().state, 'saved');
  sessionStorage.setItem(key, JSON.stringify(ballot));
  const legacy = await reload();
  assert.deepEqual(legacy.pollAnswers(), ballot.ratings);
  assert.equal(legacy.getPollStatus(), '');
  legacy.flushPendingPoll();
  assert.equal(request.mock.callCount(), 1);
});

test('a rejected ballot keeps its choices without signaling a save or silently resubmitting', async t => {
  const stored = storedBallot(t, {...ballot, state: 'pending'});
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(null, {status: 400}));
  const poll = await reload();
  const saved = t.mock.fn();
  poll.onPollSaved(saved);
  await poll.flushPendingPoll();
  assert.equal(stored().state, 'rejected');
  assert.equal(saved.mock.callCount(), 0);
  const again = await reload();
  assert.deepEqual(again.pollAnswers(), ballot.ratings);
  assert.equal(again.pollPolicy(), ballot.policy);
  again.flushPendingPoll();
  assert.equal(request.mock.callCount(), 1);
});
