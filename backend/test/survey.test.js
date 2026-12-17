import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../worker/index.js';

function setup(seedLegacy = () => {}, limiter = {limit: async () => ({success:true})}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../drizzle/0000_responses.sql', import.meta.url), 'utf8'));
  seedLegacy(sqlite);
  sqlite.exec(readFileSync(new URL('../drizzle/0001_survey_versions.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../drizzle/0002_case_responses.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../drizzle/0003_poll_responses.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../drizzle/0004_poll_sampling.sql', import.meta.url), 'utf8'));
  const env = {
    SURVEY_WRITE_LIMIT: limiter,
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
  const api = async (path, data) => {
    const init = data === undefined ? {} : {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
    };
    return worker.fetch(new Request('https://example.test/api/' + path, init), env);
  };
  api.db = sqlite;
  return api;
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
  assert.equal((await api('results?version=99')).status, 400);
});

test('v3 validates the last five cases and keeps per-skill statuses and reviews distinct', async () => {
  const api = setup();
  const id = 'analyze-interviews';
  const base = {version:3, submissionId:crypto.randomUUID()};
  const post = (answer, extra = {}) => api('responses', {...base, ratings:{[id]:answer}, ...extra});
  for (const invalid of [3, {}, {status:'skip'}, {status:'unsure',cases:1}, {cases:6, assisted:0},
    {cases:0,assisted:0}, {cases:2,assisted:3}, {cases:3,assisted:-1}, {cases:2,assisted:1.5},
    {cases:2,assisted:1,review:'some'}, {cases:3,assisted:0,review:'none'},
    {cases:1,assisted:1,review:'never'}, {cases:2,assisted:1,email:'anything'}]) {
    assert.equal((await post(invalid)).status, 400);
  }
  assert.equal((await post({status:'no-cases'},{review:'all'})).status, 400);
  assert.equal((await post({status:'unsure'},{version:2})).status, 400);
  assert.equal((await post({cases:5, assisted:2, review:'some'})).status, 200);
  assert.equal((await post({review:'some', assisted:2, cases:5})).status, 200);
  assert.equal((await post({assisted:2,cases:5})).status, 409);
  assert.equal((await post({status:'unsure'})).status, 409);
  assert.equal((await api('responses', {...base, version:2, ratings:{'write-briefs':3}})).status, 409);
  const old = {submissionId:crypto.randomUUID(), ratings:{'write-briefs':4}};
  assert.equal((await api('responses', old)).status, 200);
  assert.equal((await api('responses', {...old, version:3,ratings:{[id]:{status:'no-cases'}}})).status, 409);
  assert.equal((await api('responses', {...old, version:2,ratings:{[id]:2}})).status, 400);
  assert.equal((await post({status:'no-cases'}, {ratings:{unknown:{status:'no-cases'}}})).status, 400);
});

test('v3 releases eligible cases, participation, review and months at independent thresholds', async () => {
  const api = setup();
  const id = 'write-analysis-code';
  const get = async (filters='') => (await api('results?version=3' + filters)).json();
  const post = async answer => {
    const res = await api('responses', {version:3,submissionId:crypto.randomUUID(),teamSize:'2-5',
      ratings:{[id]:answer,'document-data':{status:'unsure'}}});
    assert.equal(res.status, 200);
  };
  const blank = await get();
  assert.equal(Object.keys(blank.skills).length, 22);
  assert.deepEqual(blank.submissions, {state:'empty',n:0});
  assert.equal(blank.skills[id].state, 'empty');
  // Exercise all five bands and the exact 25%, 50%, and 75% cut points.
  for (const [cases, assisted] of [[5,0],[5,1],[4,1],[4,2],[4,3]]) {
    for (let i=0; i<2; i++) await post({cases, assisted,...(assisted ? {review:'all'} : {})});
  }
  const main = await get();
  assert.deepEqual(main.skills[id].counts, [2,2,2,2,2]);
  assert.deepEqual(main.skills[id].review, {state:'suppressed',n:null,counts:null});
  assert.deepEqual(main.skills[id].participation.counts, {eligible:10,'no-cases':0,unsure:0});
  assert.equal(main.submissions.n,10);
  assert.match(main.collectionPeriod.first, /^\d{4}-\d{2}$/);
  const small = await get('&teamSize=2-5');
  assert.equal(small.threshold,20);
  assert.deepEqual(small.submissions,{state:'suppressed',n:null});
  assert.deepEqual(small.collectionPeriod,{first:null,last:null});
  assert.equal(small.skills[id].n,null);
  assert.equal(small.skills['document-data'].state, 'empty');
  assert.deepEqual(small.skills['document-data'].participation,{state:'suppressed',n:null,counts:null});
  for (let i=0; i<6; i++) await post({status:'no-cases'});
  for (let i=0; i<4; i++) await post({status:'unsure'});
  const cohort = await get('&teamSize=2-5');
  assert.equal(cohort.skills[id].state,'suppressed');
  assert.equal(cohort.skills[id].counts,null);
  assert.deepEqual(cohort.skills[id].participation,{state:'suppressed',n:null,counts:null});
  assert.equal(cohort.skills['document-data'].participation.counts.unsure,20);
  assert.equal(cohort.submissions.n,20);
  for (let i=0; i<12; i++) await post({cases:2,assisted:2,review:'some'});
  const available = await get('&teamSize=2-5');
  assert.deepEqual(available.skills[id].counts,[2,2,2,2,14]);
  assert.deepEqual(available.skills[id].review,{state:'available',n:20,counts:{none:0,some:12,all:8}});
  assert.equal((await get('&hq=asia')).skills[id].state, 'empty');
  const legacy = await (await api('results?version=2')).json();
  assert.equal(Object.keys(legacy.skills).length,18);
  assert.equal(legacy.skills['frame-decisions'].state,'empty');
});

test('write bursts are limited by a shared route key without using visitor identity', async () => {
  const keys=[];
  const api=setup(undefined,{limit: async ({key}) => {
    keys.push(key);
    return {success:false};
  }});
  const result=await api('responses',{version:3, submissionId:crypto.randomUUID(),ratings:{'write-briefs':{status:'unsure'}}});
  assert.equal(result.status,429);
  assert.equal(result.headers.get('Retry-After'),'60');
  assert.equal((await api('results?version=3')).status,200);
  assert.deepEqual(keys,['public-survey-writes']);
});

test('participation cannot disclose a withheld usage denominator in either cohort', async () => {
  const api = setup();
  const id = 'write-briefs';
  const tally = async query => (await (await api('results?version=3' + query)).json()).skills[id];
  const add = async answer => {
    const res = await api('responses',{version:3, submissionId:crypto.randomUUID(),teamSize:'1',ratings:{[id]:answer}});
    assert.equal(res.status,200);
  };
  const hidden = {state:'suppressed',n:null,counts:null};
  // Twenty status-only ballots can publish participation with a genuinely empty usage distribution.
  for (let i=0; i<20; i++) await add({status:'no-cases'});
  for (const filters of ['', '&teamSize=1']) {
    const item = await tally(filters);
    assert.deepEqual(item.counts,null);
    assert.equal(item.state,'empty');
    assert.deepEqual(item.participation,{state:'available',n:20,counts:{eligible:0,'no-cases':20,unsure:0}});
  }
  await add({cases:1,assisted:0});
  for (const filters of ['', '&teamSize=1']) {
    const item=await tally(filters);
    assert.equal(item.state,'suppressed');
    assert.deepEqual(item.participation,hidden);
  }
  for (let i=1; i<10; i++) await add({cases:1,assisted:0});
  assert.equal((await tally('')).participation.counts.eligible,10);
  assert.deepEqual((await tally('&teamSize=1')).participation,hidden);
});

test('quick poll ballots grow within a visit and validate every follow-up', async () => {
  const api = setup();
  const post = data => api('responses', data);
  const submissionId = crypto.randomUUID();
  const ok = ratings => post({version:4, submissionId, ratings});
  assert.equal((await ok({'write-briefs':{used:'yes'}})).status, 200);
  assert.equal((await ok({'write-briefs':{used:'yes', outcome:'light-edits'}, 'build-charts':{used:'no', reason:'not-allowed'}})).status, 200);
  assert.equal((await post({version:4, submissionId, policy:'restricted', ratings:{'write-briefs':{outcome:'light-edits', used:'yes'}, 'build-charts':{used:'no', reason:'not-allowed'}}})).status, 200);
  const bad = [
    {'write-briefs':{used:'maybe'}},
    {'write-briefs':{used:'yes', reason:'not-allowed'}},
    {'write-briefs':{used:'no', outcome:'light-edits'}},
    {'write-briefs':{used:'not-recent', outcome:'light-edits'}},
    {'write-briefs':{used:'yes', outcome:'great'}},
    {'write-briefs':'yes'},
    {'unknown-skill':{used:'yes'}},
    {}
  ];
  for (const ratings of bad) assert.equal((await post({version:4, submissionId:crypto.randomUUID(), ratings})).status, 400, JSON.stringify(ratings));
  assert.equal((await post({version:4, submissionId:crypto.randomUUID(), policy:'sometimes', ratings:{'write-briefs':{used:'yes'}}})).status, 400);
  assert.equal((await post({version:4, submissionId:crypto.randomUUID(), teamSize:'2-5', ratings:{'write-briefs':{used:'yes'}}})).status, 400);
  assert.equal((await post({version:3, submissionId:crypto.randomUUID(), policy:'yes', ratings:{'write-briefs':{cases:1, assisted:0}}})).status, 400);
  const results = await (await api('results?version=4')).json();
  assert.equal(results.version, 4);
  assert.equal(results.submissions.state, 'suppressed');
  assert.equal(results.skills['write-briefs'].state, 'suppressed');
  assert.equal(results.skills['write-briefs'].counts, null);
  assert.equal(results.skills['frame-decisions'].state, 'empty');
  assert.equal((await api('results?version=4&teamSize=2-5')).status, 400);
});

test('only v4 accepts and reports the ten additional tasks', async () => {
  const api = setup();
  const added = ['diagnose-changes', 'predict-outcomes', 'validate-dashboards', 'automate-workflows', 'monitor-systems',
    'explore-data', 'analyze-surveys', 'plan-studies', 'check-scales', 'model-costs'];
  const ids = async version => Object.keys((await (await api('results?version=' + version)).json()).skills);
  const previous = await ids(3);
  assert.deepEqual((await ids(4)).sort(), [...previous, ...added].sort());
  for (const version of [1, 2, 3]) {
    const historical = await ids(version);
    assert.equal(historical.length, version === 3 ? 22 : 18);
    for (const id of added) {
      assert.ok(!historical.includes(id));
      const ratings = {[id]:version === 3 ? {cases:1, assisted:0} : 3};
      assert.equal((await api('responses', {version, submissionId:crypto.randomUUID(), ratings})).status, 400);
    }
  }
});

test('existing v4 ballots can grow to 32 answers without resetting results or counting twice', async () => {
  const api = setup();
  const results = async version => (await api('results?version=' + version)).json();
  const all = Object.keys((await results(4)).skills);
  assert.equal(all.length, 32);
  const original = all.slice(0, 27);
  const added = all.filter(id => !original.includes(id));
  const receipts = Array.from({length:10}, () => crypto.randomUUID());
  const save = async (submissionId, ids) => {
    // A full ballot with the longest follow-up and workplace answer must fit the request limit.
    const ratings = Object.fromEntries(ids.map(id => [id, {used:'yes', outcome:'substantial-fixes'}]));
    const response = await api('responses', {version:4, submissionId, ratings, policy:'restricted'});
    assert.equal(response.status, 200);
  };
  for (const receipt of receipts) await save(receipt, original);
  const before = await results(4);
  for (const id of added) assert.equal(before.skills[id].state, 'empty');
  for (const receipt of receipts.slice(0, 4)) await save(receipt, all);
  const small = await results(4);
  for (const id of added) {
    const skill = small.skills[id];
    assert.equal(skill.state, 'suppressed');
    assert.equal(skill.n, 4);
    assert.equal(skill.counts, null);
    assert.deepEqual(skill.outcome, {state:'suppressed', n:null, counts:null});
    assert.deepEqual(skill.notRecent, {state:'suppressed', n:null});
  }
  for (const receipt of receipts.slice(4)) await save(receipt, all);
  const after = await results(4);
  assert.deepEqual(after.submissions, {state:'available', n:10});
  assert.deepEqual(after.policy, before.policy);
  assert.deepEqual(after.collectionPeriod, before.collectionPeriod);
  for (const id of original) assert.deepEqual(after.skills[id], before.skills[id]);
  for (const id of added) {
    assert.deepEqual(after.skills[id].counts, {yes:10, no:0});
    assert.equal(after.skills[id].outcome.counts['substantial-fixes'], 10);
  }
});

test('v4 publishes progress without revealing the split until five eligible answers', async () => {
  const api = setup();
  const id = 'query-hr-data';
  const results = async () => (await api('results?version=4')).json();
  const vote = async (answer, submissionId = crypto.randomUUID()) => {
    const res = await api('responses', {version:4, submissionId, policy:'restricted', ratings:{[id]:answer}});
    assert.equal(res.status, 200);
  };
  assert.equal((await results()).threshold, 5);
  const first = crypto.randomUUID();
  await vote({used:'yes', outcome:'light-edits'}, first);
  const one = await results();
  assert.deepEqual(one.submissions, {state:'suppressed', n:1});
  assert.deepEqual(one.policy, {state:'suppressed', n:1, counts:null});
  assert.equal(one.skills[id].n, 1);
  await vote({used:'no', reason:'not-allowed'}, first);
  assert.deepEqual((await results()).skills[id], one.skills[id]);
  const yes = {used:'yes', outcome:'light-edits'};
  for (let i=0; i<3; i++) await vote(yes);
  await vote({used:'not-recent'});
  const four = await results();
  assert.equal(four.submissions.n, 5);
  assert.equal(four.policy.counts.restricted, 5);
  assert.deepEqual(four.skills[id], {...one.skills[id], n:4});
  const fifth = crypto.randomUUID();
  await vote(yes, fifth);
  const five = (await results()).skills[id];
  assert.deepEqual(five.counts, {yes:4, no:1});
  assert.deepEqual(five.notRecent, {state:'available', n:1});
  assert.deepEqual(five.outcome, {state:'suppressed', n:4, counts:null});
  assert.deepEqual(five.reason, {state:'suppressed', n:1, counts:null});
  await vote({used:'not-recent'}, fifth);
  assert.deepEqual((await results()).skills[id], four.skills[id]);
  await vote(yes, fifth);
  await vote({used:'yes', outcome:'not-usable'});
  assert.deepEqual((await results()).skills[id].outcome,
    {state:'available', n:5, counts:{'light-edits':4, 'substantial-fixes':0, 'error-caught':0, 'not-usable':1}});
});

test('a receipt from an earlier questionnaire cannot be reused by the quick poll or vice versa', async () => {
  const api = setup();
  const post = data => api('responses', data);
  const submissionId = crypto.randomUUID();
  assert.equal((await post({version:3, submissionId, ratings:{'write-briefs':{cases:1, assisted:1}}})).status, 200);
  assert.equal((await post({version:4, submissionId, ratings:{'write-briefs':{used:'yes'}}})).status, 409);
  const pollId = crypto.randomUUID();
  assert.equal((await post({version:4, submissionId:pollId, ratings:{'write-briefs':{used:'yes'}}})).status, 200);
  assert.equal((await post({version:3, submissionId:pollId, ratings:{'write-briefs':{cases:1, assisted:1}}})).status, 409);
  assert.equal((await post({version:2, submissionId:pollId, ratings:{'write-briefs':3}})).status, 409);
});

test('poll sampling persists unanswered exposures and first-answer sources without public disclosure', async () => {
  const api = setup();
  const [anchor, a, b, c] = ['query-hr-data', 'estimate-impact', 'monitor-ai', 'code-comments'];
  const submissionId = crypto.randomUUID();
  const ratings = {[anchor]:{used:'yes'}};
  const sampling = {anchor, entry:'skill', revision:1, assigned:[a,b,c], shown:[], sources:{[anchor]:'self_selected'}};
  const send = (sample = sampling) => api('responses', {version:4, submissionId, ratings, sampling:sample});
  const stored = () => JSON.parse(api.db.prepare('SELECT sampling FROM poll_responses').get().sampling);
  const report = () => api.db.prepare(readFileSync(new URL('../scripts/poll-sampling.sql', import.meta.url), 'utf8')).all();
  const before = structuredClone(sampling);
  assert.equal((await send()).status, 200);
  assert.deepEqual(stored(), sampling);
  sampling.shown.push(b, a);
  sampling.revision++;
  assert.equal((await send()).status, 200);
  assert.deepEqual(stored(), sampling);
  const pending = report().find(row => row.task === b);
  assert.equal(pending.shown_unanswered, 1);
  assert.equal(report().find(row => row.task === c).shown, 0);
  assert.equal((await send(before)).status, 200);
  assert.deepEqual(stored(), sampling);
  assert.equal((await send({...sampling, shown:[a], revision:3})).status, 400);
  assert.equal((await send({...sampling, assigned:[b,a,c], revision:3})).status, 400);
  sampling.revision++;
  sampling.sources[a] = 'randomly_assigned';
  sampling.sources[b] = 'self_selected';
  ratings[a] = {used:'not-recent'};
  ratings[b] = {used:'no'};
  assert.equal((await send()).status, 200);
  assert.equal((await send()).status, 200);
  assert.equal(report().find(row => row.task === a).random_not_recent, 1);
  assert.equal(report().find(row => row.task === b).shown_answered_elsewhere, 1);
  assert.equal((await send({...sampling, revision:4, sources:{...sampling.sources,[a]:'self_selected'}})).status, 400);
  ratings[a] = {used:'yes',outcome:'light-edits'};
  sampling.revision++;
  assert.equal((await send()).status, 200);
  assert.equal(report().find(row => row.task === a).random_yes, 1);
  assert.equal(api.db.prepare('SELECT count(*) AS n FROM poll_responses').get().n, 1);
  const result = await (await api('results?version=4')).json();
  assert.equal(result.skills[a].n, 1);
  assert.equal(result.skills[c].n, 0);
  assert.doesNotMatch(JSON.stringify(result), /receipt|sampling|sources|assigned|shown|self_selected/);
  assert.equal((await api('results?version=4&source=self_selected')).status,400);
  await api('responses', {version:4, submissionId:crypto.randomUUID(), ratings:{[c]:{used:'yes'}}});
  assert.equal(report().find(row => row.task === c).legacy_answers, 1);
});

test('a Quick poll ballot can receive one later draw on an unanswered skill card', async () => {
  const api = setup();
  const submissionId = crypto.randomUUID();
  const [first, card, a, b, c] = ['query-hr-data','estimate-impact','code-comments','monitor-ai','design-surveys'];
  const ratings = {[first]:{used:'yes'}};
  const sources = {[first]:'self_selected'};
  const initial = {anchor:first, entry:'survey', revision:1, assigned:[], shown:[], sources};
  const send = sampling => api('responses', {version:4, submissionId, ratings, sampling});
  assert.equal((await send(initial)).status, 200);
  ratings[card] = {used:'no'};
  sources[card] = 'self_selected';
  const draw = {...initial, revision:2, anchor:card, entry:'skill', assigned:[a,b,c]};
  assert.equal((await send({...draw, assigned:[first,b,c]})).status, 400);
  assert.equal((await send({...draw, anchor:first})).status, 400);
  assert.equal((await send(draw)).status, 200);
  assert.equal((await send({...initial, revision:3})).status, 400);
  assert.equal((await send({...draw, revision:3, assigned:[b,a,c]})).status, 400);
  assert.deepEqual(JSON.parse(api.db.prepare('SELECT sampling FROM poll_responses').get().sampling), draw);
});

test('reject invalid randomization metadata and allow a full ballot with provenance', async () => {
  const api = setup();
  const ids = Object.keys((await (await api('results?version=4')).json()).skills);
  const [anchor,a,b,c,d] = ids;
  const ratings = Object.fromEntries(ids.map(id => [id, {used:'yes',outcome:'substantial-fixes'}]));
  const sources = Object.fromEntries(ids.map(id => [id, 'self_selected']));
  sources[a] = 'randomly_assigned';
  const sampling = {anchor, entry:'survey', revision:1, assigned:[a,b,c], shown:[a,b], sources};
  const submit = patch => api('responses', {version:4, submissionId:crypto.randomUUID(), ratings,
    policy:'restricted', sampling:{...sampling, ...patch}});
  assert.equal((await submit({})).status,200);
  for (const patch of [
    {assigned:[anchor]}, {assigned:[a,b,c,d]}, {assigned:[a,b,b]}, {assigned:[a,b,'unknown']},
    {shown:[a,d]}, {shown:[b]}, {shown:[a,a]}, {sources:{}}, {sources:{...sources,[d]:'randomly_assigned'}},
    {entry:'other'}, {revision:0}, {revision:1.2}, {email:'x'}, {anchor:'missing'}
  ]) assert.equal((await submit(patch)).status,400, JSON.stringify(patch));
  assert.equal((await api('responses', {version:2, submissionId:crypto.randomUUID(), ratings:{'write-briefs':3}, sampling})).status,400);
});
