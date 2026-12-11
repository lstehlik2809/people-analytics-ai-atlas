import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../worker/index.js';

function setup(seedLegacy = () => {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../drizzle/0000_responses.sql', import.meta.url), 'utf8'));
  seedLegacy(sqlite);
  sqlite.exec(readFileSync(new URL('../drizzle/0001_survey_versions.sql', import.meta.url), 'utf8'));
  const env = {
    DB: {
      batch: queries => Promise.all(queries.map(query => query.all())),
      prepare(sql) {
        const statement = sqlite.prepare(sql);
        const bound = (...values) => ({
          first: async () => statement.get(...values),
          all: async () => ({results:statement.all(...values)})
        });
        return {...bound(), bind:bound};
      }
    }
  };
  return async (path, data) => {
    const init = data === undefined ? {} : {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
    };
    return worker.fetch(new Request('https://example.test/api/' + path, init), env);
  };
}

test('ratings persist exactly once and only qualifying groups expose counts', async () => {
  const api = setup();
  const post = data => api('responses', data);
  const results = async (filters = '') => (await (await api('results' + filters)).json()).skills;
  const ballot = {submissionId:crypto.randomUUID(), teamSize:'2-5', ratings:{'write-briefs':3}};
  assert.equal((await results())['write-briefs'].state, 'empty');
  assert.equal((await post(ballot)).status, 200);
  assert.equal((await post(ballot)).status, 200);
  assert.equal((await post({...ballot, teamSize:'16+'})).status, 409);
  assert.deepEqual((await results())['write-briefs'], {state:'available',n:1,counts:[0,0,1,0,0]});
  assert.deepEqual((await results('?teamSize='))['write-briefs'], {state:'available',n:1,counts:[0,0,1,0,0]});
  assert.deepEqual((await results('?teamSize=2-5'))['write-briefs'], {state:'suppressed',n:null,counts:null});
  const answers = [1,2,4,5].map(rating => ({
    ...ballot, submissionId:crypto.randomUUID(), ratings:{'write-briefs':rating},
    hq:'europe', companySize:'<250'
  }));
  for (const data of answers) assert.equal((await post(data)).status, 200);
  assert.deepEqual((await results('?teamSize=2-5'))['write-briefs'], {state:'available',n:5,counts:[1,1,1,1,1]});
  assert.equal((await results('?companySize=%3C250&teamSize=2-5&hq=europe'))['write-briefs'].state, 'suppressed');
  assert.equal((await results('?hq=oceania'))['write-briefs'].state, 'empty');
  assert.equal((await results())['build-charts'].state, 'empty');
});

test('accepts skipped profile fields and rejects unknown questions, scores, dimensions and raw identity', async () => {
  const api = setup();
  const ballot = {submissionId:crypto.randomUUID(), ratings:{'frame-decisions':4}};
  assert.equal((await api('responses',ballot)).status, 200);
  for (const fields of [{ratings:{}}, {ratings:{'unknown':5}}, {ratings:{'frame-decisions':6}}, {teamSize:'other'}, {email:'irrelevant'}, {submissionId:'invalid'}]) {
    assert.equal((await api('responses', {...ballot, ...fields})).status, 400);
  }
  assert.equal((await api('results?hq=invalid')).status, 400);
  assert.equal((await api('results?unknown=1')).status, 400);
  assert.equal((await api('responses')).status, 405);
});

test('migration retains legacy ballots and nonce retries; versions never mix', async () => {
  const submissionId = crypto.randomUUID();
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(submissionId));
  const receipt = Buffer.from(bytes).toString('hex');
  const ratings = {'write-briefs':3};
  let db;
  const api = setup(sqlite => {
    db = sqlite;
    sqlite.prepare('INSERT INTO responses (receipt, ratings) VALUES (?, ?)').run(receipt, JSON.stringify(ratings));
  });
  const result = async version => (await api('results' + version)).json();
  assert.equal((await api('responses', {submissionId, ratings})).status, 200);
  assert.equal((await api('responses', {version:2, submissionId, ratings})).status, 409);
  assert.equal((await result('')).skills['write-briefs'].n, 1);
  assert.deepEqual(await result(''), await result('?version=1'));
  assert.equal((await result('?version=2')).skills['write-briefs'].n, 0);
  assert.deepEqual((await result('?version=2')).collectionPeriod, {first:null, last:null});
  const newBallot = {version:2, submissionId:crypto.randomUUID(), ratings, review:'some'};
  assert.equal((await api('responses', newBallot)).status, 200);
  assert.equal((await api('responses', {...newBallot, review:'all'})).status, 409);
  assert.equal((await api('responses', {submissionId:newBallot.submissionId, ratings})).status, 409);
  assert.equal((await result('?version=2')).skills['write-briefs'].n, 1);
  assert.equal((await result('')).skills['write-briefs'].n, 1);
  assert.equal(db.prepare('SELECT collection_month FROM responses WHERE survey_version=1').get().collection_month, null);
  const collectionMonth = new Date().toISOString().slice(0,7);
  assert.deepEqual((await result('?version=2')).collectionPeriod, {first:collectionMonth,last:collectionMonth});
  // A retry months later should preserve the original collection period.
  db.prepare("UPDATE responses SET collection_month='2024-06' WHERE survey_version=2").run();
  assert.equal((await api('responses', newBallot)).status, 200);
  assert.deepEqual((await result('?version=2')).collectionPeriod, {first:'2024-06',last:'2024-06'});
});

test('team-wide review denominator includes only eligible respondents who answered', async () => {
  const api = setup();
  const get = async (filters = '') => (await api('results?version=2' + filters)).json();
  const post = (ratings, extras = {}) => api('responses', {
    version:2, submissionId:crypto.randomUUID(), teamSize:'2-5', ratings, ...extras
  });
  const mixed = {'write-briefs':2, 'query-hr-data':3};
  const emptyReview = {state:'empty', n:0, counts:null};
  assert.equal((await post({'write-briefs':1})).status, 200);
  assert.equal((await post(mixed, {review:null})).status, 200);
  assert.deepEqual((await get()).review, emptyReview);
  assert.deepEqual((await get('&teamSize=2-5')).collectionPeriod, {first:null, last:null});
  assert.equal((await post({'write-briefs':1}, {review:'none'})).status, 400);
  assert.equal((await post(mixed, {review:'always'})).status, 400);
  assert.equal((await post(mixed, {review:'all'})).status, 200);
  assert.deepEqual((await get()).review, {state:'suppressed',n:null,counts:null});
  assert.equal((await get()).skills['query-hr-data'].n, 2);
  for (const review of ['some','some','none','all'])
    assert.equal((await post(mixed, {review})).status, 200);
  const expected = {state:'available',n:5,counts:{none:1,some:2,all:2}};
  assert.deepEqual((await get()).review, expected);
  assert.deepEqual((await get('&teamSize=2-5')).review, expected);
  assert.equal((await get('&teamSize=2-5')).collectionPeriod.first, new Date().toISOString().slice(0,7));
  assert.deepEqual((await get('&teamSize=16%2B')).review, emptyReview);
  for (const version of [3,'2',null]) assert.equal((await post(mixed, {version})).status, 400);
  assert.equal((await post(mixed,{version:1,review:'all'})).status, 400);
  assert.equal((await post(mixed,{collectionMonth:'1990-01'})).status, 400);
  assert.equal((await api('results?version=3')).status, 400);
});
