import {appendFile, readFile} from 'node:fs/promises';

const file = process.argv[2] ?? new URL('../evidence.json', import.meta.url);
const atlas = JSON.parse(await readFile(file, 'utf8'));
const records = [...atlas.frameworks, ...atlas.areas.flatMap(area =>
  area.skills.flatMap(skill => skill.evidence))];
const targets = new Map();

function sourceUrl(value) {
  let ref = value.trim().replace(/^doi:\s*/i, '');
  if (/^10\.\d{4,9}\//.test(ref)) ref = 'https://doi.org/' + ref;
  if (/^arxiv:\s*/i.test(ref)) ref = 'https://arxiv.org/abs/' + ref.replace(/^arxiv:\s*/i, '');
  const url = new URL(ref);
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Unsupported source link: ' + value);
  url.hash = '';
  if (['doi.org', 'dx.doi.org'].includes(url.hostname)) {
    url.protocol = 'https:';
    url.hostname = 'doi.org';
    url.pathname = url.pathname.toLowerCase();
  }
  return url.href;
}

for (const record of records) {
  const values = [record.url, record.doi, record.dataUrl, record.provenanceUrl, record.updateUrl].filter(Boolean);
  if (record.identifier && /^(?:https?:\/\/|doi:|10\.\d{4,9}\/|arxiv:)/i.test(record.identifier)) {
    values.push(record.identifier);
  }
  if (!values.length) throw new Error('Source has no checkable citation: ' + record.title);
  for (const value of values) {
    const url = sourceUrl(value);
    if (!targets.has(url)) targets.set(url, new Set());
    targets.get(url).add(record.title);
  }
}

async function check(url) {
  try {
    // Request the same landing page a reader opens. Some publishers reject HEAD.
    const response = await fetch(url, {
      redirect:'follow',
      headers:{'User-Agent':'PeopleAnalyticsAIAtlas-LinkCheck/1.0 (+https://github.com/lstehlik2809/people-analytics-ai-atlas)'},
      signal:AbortSignal.timeout(12000)
    });
    await response.body?.cancel();
    const status = response.status;
    if (response.ok) return {state:'Reachable', detail:'HTTP ' + status};
    if ([404,410].includes(status)) return {state:'Missing', detail:'HTTP ' + status};
    if ([401,403,429].includes(status)) return {state:'Restricted', detail:'HTTP ' + status};
    return {state:'Unverified', detail:'HTTP ' + status};
  } catch (error) {
    return {state:'Unverified', detail:error.name === 'TimeoutError' ? 'Timed out' : 'Network or redirect error'};
  }
}

const urls = [...targets.keys()].sort();
if (!urls.length) throw new Error('No source links found.');
const results = [];
for (let i=0; i<urls.length; i+=3) {
  const batch = urls.slice(i, i+3);
  results.push(...await Promise.all(batch.map(async url => ({url, ...await check(url)}))));
}

const counts = Object.fromEntries(['Reachable','Missing','Restricted','Unverified'].map(state =>
  [state, results.filter(result => result.state === state).length]));
const lines = [
  '## Evidence source link check', '',
  `${urls.length} unique links checked on ${new Date().toISOString().slice(0,10)} (UTC).`, '',
  '| Reachable | Missing (404/410) | Restricted (401/403/429) | Unverified |',
  '| ---: | ---: | ---: | ---: |',
  `| ${counts.Reachable} | ${counts.Missing} | ${counts.Restricted} | ${counts.Unverified} |`, '',
  'A reachable link confirms an HTTP response. Editorial review covers citation accuracy and whether the findings still apply.'
];
function plain(text) {
  return String(text).replace(/[\r\n]/g, ' ').replace(/[&<>]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[char]));
}
for (const state of ['Missing','Restricted','Unverified']) {
  if (!counts[state]) continue;
  lines.push('', '### ' + state, '');
  for (const {url, detail} of results.filter(result => result.state === state)) {
    lines.push('- ' + [...targets.get(url)].map(plain).join(' / ') + ' (' + detail + ') <' + url + '>');
  }
}
const report = lines.join('\n') + '\n';
process.stdout.write(report);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, report);
if (counts.Missing) process.exitCode = 1;
