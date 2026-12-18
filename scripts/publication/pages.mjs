import {gradeLabel} from '../../workflow-model.js';
import {competencyRoute} from '../../competencies.js';
import {routeHash} from '../../routes.js';
import {evidenceCoverage, freshnessSummary, matrixFreshness, provenanceFlags, sourceDisplayValue} from '../../source-metadata.js';

export const SITE = 'https://lstehlik2809.github.io/people-analytics-ai-atlas/';
const ATLAS = 'People Analytics AI Atlas';

const studyFields = [
  ['role', 'Source role'], ['directness', 'Directness'], ['design', 'Study design']
];
const documentationFields = [
  ['publicationStatus', 'Publication status'],
  ['model', 'Model evaluated'], ['evaluationDate', 'Evaluation date'], ['observedPeriod', 'Observation period'],
  ['provenance', 'Source provenance'], ['doi', 'DOI']
];
export const sourceFields = [...studyFields, ...provenanceFlags, ...documentationFields];
export const pilotFields = [
  ['input', 'Prepare the inputs'], ['baseline', 'Set up the comparison'],
  ['check', 'Review the work'], ['outcome', 'Record outcomes and effort'],
  ['stop', 'Apply the decision rule']
];

export function escape(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function link(href, label, download = false) {
  return `<a href="${escape(href)}"${download ? ' download' : ''}>${escape(label)}</a>`;
}

function external(href, label) {
  if (!['https:', 'http:'].includes(new URL(href).protocol)) throw new Error('Invalid source URL: ' + href);
  return link(href, label);
}

function facts(pairs) {
  return `<dl class="facts">${pairs.filter(([, value]) => value).map(([label, value]) =>
    `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>`;
}

export function documentPage({title, description, path, root, css, body, imageAlt, skillId}) {
  const canonical = SITE + path;
  const mapLink = skillId
    ? link(root + '#map/' + skillId, 'Open this task in the interactive map')
    : link(root + '#map', 'Interactive task map');
  const image = imageAlt ? `
<meta property="og:image" content="${canonical}share.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escape(imageAlt)}">
<meta name="twitter:card" content="summary_large_image">` : '';
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} | ${ATLAS}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${canonical}">
<link rel="sitemap" type="application/xml" href="${root}sitemap.xml">
<meta property="og:type" content="${imageAlt ? 'article' : 'website'}">
<meta property="og:site_name" content="${ATLAS}">
<meta property="og:title" content="${escape(title)} | ${ATLAS}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${canonical}">${image}
${css.map(file => `<link rel="stylesheet" href="${root}${file}">`).join('\n')}
</head><body>
<a class="skip" href="#content">Skip to content</a>
<header class="publication-header"><a class="brand" href="${root}">${ATLAS}</a><nav aria-label="Atlas navigation">${mapLink} · ${link(root + '#methods', 'Methods')}</nav></header>
${body}
<footer>${link(root + 'skills/', 'Task directory')}${link(root + 'downloads/evidence.csv', 'Download evidence table (CSV)', true)}${link(root + '#methods', 'Methods and editorial policy')}</footer>
</body></html>
`;
}

function sourceCard(source) {
  const flags = provenanceFlags.map(([key, label]) => {
    const value = sourceDisplayValue(source, key);
    return `<div><dt>${escape(label)}</dt><dd>${value === 'Yes' ? '<strong>Yes</strong>' : escape(value)}</dd></div>`;
  }).join('');
  return `<article class="public-source">
<h4>${external(source.url, source.title)}</h4>
<div class="source-byline source-note"><span>${[source.author, source.year, source.kind].filter(Boolean).map(escape).join(' · ')}</span>
<dl class="source-flags">${flags}</dl></div>
<p class="source-freshness"><strong>${escape(source.freshness)}</strong> · ${escape(source.freshnessNote)}${source.updateUrl ? ' ' + external(source.updateUrl, 'Check the timeline') : ''}</p>
<p><strong>Finding.</strong> ${escape(source.finding)}</p><p><strong>Limitation.</strong> ${escape(source.limit)}</p>
${facts([...studyFields, ...documentationFields].map(([key, label]) => [label, source[key]]))}
<p>${external(source.provenanceUrl, 'Verify authorship and evaluation')}</p>
${source.dataUrl ? external(source.dataUrl, 'Source data') : ''}
</article>`;
}

function sourceGroups(sources) {
  const preferred = ['Assistance evidence', 'Risk evidence', 'Usage signal', 'Context'];
  const roles = new Set([...preferred, ...sources.map(source => source.role)]);
  return [...roles].map(role => {
    const matches = sources.filter(source => source.role === role);
    return matches.length ? `<h3>${escape(role)}</h3>\n${matches.map(sourceCard).join('\n')}` : '';
  }).join('\n');
}

function pilotBlock(skill, root) {
  const pilot = skill.pilot;
  if (!pilot) return '';
  return `<section id="pilot"><p class="eyebrow">Editorial pilot plan</p><h2>Feasibility and safety pilot</h2>
<p class="lead">${escape(pilot.question)}</p>
<p>Agree on a rule before starting. The thresholds below are examples for a small trial. Passing one supports further testing only.</p>
<dl>${pilotFields.map(([key, label]) =>
    `<div class="public-pilot-step"><dt>${label}</dt><dd>${escape(pilot[key])}</dd></div>`).join('')}</dl>
<nav class="publication-actions" aria-label="Pilot actions">${link(root + '#pilot/' + skill.id, 'Open the interactive pilot')}${link(root + 'downloads/pilots/' + skill.id + '.md', 'Download editable pilot template (Markdown)', true)}</nav></section>`;
}

function workflowContinuation(area, nextStep) {
  let heading = 'Choose another work area';
  let links = link('../', 'Browse the task directory');
  if (nextStep.kind === 'skill') {
    heading = 'Next task in ' + area.title;
    links = link('../' + nextStep.skill.id + '/', nextStep.skill.title + ' →');
  } else if (nextStep.kind === 'stage') {
    heading = 'Next stage · ' + nextStep.title;
    links = nextStep.areas.map(nextArea => link('../#' + nextArea.id, nextArea.title + ' →')).join('');
  }
  return `<nav class="workflow-next no-print" aria-label="Continue through the workflow"><h2>${escape(heading)}</h2><div class="publication-actions">${links}</div></nav>`;
}

export function skillPage(area, skill, css, reviewPath, nextStep = {kind: 'end'}, groups) {
  const root = '../../';
  const self = 'skills/' + skill.id + '/';
  const checklist = (skill.checklist ?? []).map(item => `<li>${escape(item)}</li>`).join('');
  const surveyUrl = root + '#survey/' + skill.id;
  const mapping = groups ? '<section id="competencies"><h2>AIHR dimensions</h2>' +
    skill.competencyLinks.map(({id, reason}, i) => '<p><strong>' + (i ? 'Related' : 'Primary') + ' · ' +
      link(root + competencyRoute({}, id), groups.get(id).title) + '</strong> — ' + escape(reason) + '</p>').join('') +
    '<p class="source-note">The atlas maps this task to AIHR’s specialist model. ' +
    link(root + routeHash('methods', 'competencies', {page: 'map', skillId: skill.id}), 'How the mapping works') + '</p></section>' : '';
  const freshnessUrl = root + routeHash('methods', 'freshness', {page: 'map', skillId: skill.id});
  const coverage = evidenceCoverage(skill);
  const primaryAction = skill.pilot ? link('#pilot', 'Pilot plan') : link('#starter-tools', 'Starter prompt and checklist');
  const editorial = [['assessment', 'Practical application'], ['aiUse', 'Example of use'],
    ['failureMode', 'Typical failure'], ['outputCheck', 'How to check the output']];
  const body = `<main id="content" class="public-main"><div class="public-reading">
<nav class="eyebrow" aria-label="Directory breadcrumb">${link('../', 'Task directory')} <span aria-hidden="true">/</span> ${link('../#' + area.id, area.title)}</nav>
<h1>${escape(skill.title)}</h1><p class="lead">${escape(skill.description)}</p>
<section id="verdict" class="decision" aria-label="Editorial verdict"><h2>Verdict</h2><p>${escape(skill.verdict)}</p>
${facts([['Evidence grade', gradeLabel(skill.grade)], ['Recommended stance', skill.stance], ['Main risk', skill.risk], ['Last reviewed', skill.lastReviewed]])}
<p class="skill-freshness">${link(freshnessUrl, 'Source freshness')} · ${freshnessSummary(skill).map(escape).join(' / ')}</p>
<nav class="publication-actions skill-publication-actions" aria-label="Task actions">${primaryAction}${link('#evidence', 'Review ' + coverage.label)}${link(root + '#results/' + skill.id, 'See poll results for this task')}${link(surveyUrl, 'Answer the quick poll for this task')}</nav>
${skill.gradeRationale ? `<p id="grade-rationale"><strong>Grade rationale.</strong> ${escape(skill.gradeRationale)}</p>` : ''}
${reviewPath ? `<p class="no-print">${link(root + reviewPath + '#rating-' + skill.id, 'View this task’s Edition 3.1 grade record')}</p>` : ''}</section>
<section id="checks"><p class="eyebrow">Editorial guidance</p><h2>Using AI for this task</h2>
${editorial.filter(([key]) => skill[key]).map(([key, label]) => `<h3>${label}</h3><p>${escape(skill[key])}</p>`).join('\n')}
<h3 id="starter-tools" tabindex="-1">Starter prompt and checklist</h3><blockquote>${escape(skill.starterPrompt)}</blockquote>
<h4>Output checklist</h4><ul>${checklist}</ul>
${link(root + 'downloads/checklists/' + skill.id + '.md', 'Download checklist (Markdown)', true)}</section>
${pilotBlock(skill, root)}
${mapping}
<section id="evidence"><h2>What the evidence covers</h2><p class="source-note">${escape(coverage.scope)}</p><p>${escape(skill.evidenceSummary)}</p>
${sourceGroups(skill.evidence)}</section>
<nav class="publication-actions" aria-label="Practitioner poll">${link(surveyUrl, 'Answer the quick poll for this task')}${link(root + '#results/' + skill.id, 'See poll results for this task')}</nav>
${workflowContinuation(area, nextStep)}
<p class="source-note no-print">Use your browser’s Print command to print this task or save a PDF.</p>
<nav class="publication-actions" aria-label="Return to the task directory">${link('../#' + area.id, '← Back to ' + area.title + ' tasks')}</nav>
</div></main>`;
  return documentPage({title: skill.title, description: skill.verdict || skill.description, path: self,
    imageAlt: [skill.title, skill.grade, skill.stance].filter(Boolean).join(' · '), skillId: skill.id, root, body, css});
}

export function directoryPage(areas, css) {
  const root = '../';
  const sections = areas.map(area => `<section id="${escape(area.id)}"><h2>${escape(area.title)}</h2>
<p>${escape(area.summary)}</p>
<table class="directory-table" aria-label="${escape(area.title)} tasks">
<thead><tr><th scope="col">Task</th><th scope="col">Evidence grade</th><th scope="col">Stance</th><th scope="col">Main risk</th><th scope="col">Pilot</th></tr></thead>
<tbody>${area.skills.map(skill => `<tr><th scope="row">${link(skill.id + '/', skill.title)}</th>
<td data-label="Evidence grade">${escape(gradeLabel(skill.grade))}<small>${escape(matrixFreshness(skill))}</small></td><td data-label="Stance">${escape(skill.stance)}</td>
<td data-label="Main risk">${escape(skill.risk)}</td><td data-label="Pilot">${skill.pilot ? link(skill.id + '/#pilot', 'Pilot plan') : '—'}</td></tr>`).join('\n')}</tbody></table></section>`).join('\n');
  const body = `<main id="content" class="public-main"><p class="eyebrow">${ATLAS}</p>
<h1>Task directory</h1>
<p class="lead">Compare the evidence, recommended stance and main risk for ${areas.reduce((n, area) => n + area.skills.length, 0)} tasks across ${areas.length} People Analytics work areas.</p>
<nav class="publication-actions" aria-label="Jump to a work area">${areas.map(area => link('#' + area.id, area.title)).join('')}</nav>
<nav class="publication-actions" aria-label="Data downloads">${link(root + 'downloads/evidence.csv', 'Evidence table (CSV)', true)}${link(root + 'downloads/competencies.csv', 'AIHR mapping (CSV)', true)}${link(root + 'evidence.json', 'Evidence dataset (JSON)', true)}${link(root + 'downloads/evidence.schema.json', 'Dataset schema', true)}</nav>${sections}</main>`;
  return documentPage({title: 'Task directory', description: 'Browse evidence grades, recommendations, local checks and pilot plans for People Analytics work.', path: 'skills/', root, body, css});
}

export function sitemap(skills, reviewPath) {
  const paths = ['', 'skills/', ...skills.map(skill => 'skills/' + skill.id + '/'), reviewPath];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map(path => `  <url><loc>${SITE}${path}</loc></url>`).join('\n')}\n</urlset>\n`;
}
