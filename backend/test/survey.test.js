import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../worker/index.js';

function setup() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../drizzle/0000_responses.sql', import.meta.url), 'utf8'));
  const env = {
    DB: {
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
