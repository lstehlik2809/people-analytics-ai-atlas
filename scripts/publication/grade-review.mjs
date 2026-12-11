import assert from 'node:assert/strict';
import {documentPage, escape} from './pages.mjs';

export const gradeReviewPath = 'reviews/2026-12-11-grades/';
export const checkTitle = 'Consistency check between two AI-assisted assessments';
const gradeOrder = ['A', 'B', 'C', 'D', 'No direct evidence'];
const percent = new Intl.NumberFormat('en', {style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1});

export function agreementStats(rows) {
  const n = rows.length;
  assert.ok(n > 0, 'Agreement requires paired grades');
  const margins = gradeOrder.map(grade => ({
    grade,
    editorial: rows.filter(row => row.first === grade).length,
    model: rows.filter(row => row.second.grade === grade).length
  })).filter(group => group.editorial || group.model);
  const matches = rows.filter(row => row.first === row.second.grade).length;
  const marginalProducts = margins.reduce((sum, group) => sum + group.editorial * group.model, 0);
  // Compute (observed − expected) / (1 − expected) from the integer counts.
  const expected = marginalProducts / (n * n);
  const denominator = n * n - marginalProducts;
  const kappa = denominator === 0 ? null : (matches * n - marginalProducts) / denominator;
  return {matches, margins, observed: matches / n, expected, kappa};
}

export function compareGrades(packet, editorial, blind, decisions) {
  assert.equal(blind.model, 'gpt-6.2-astra');
  assert.equal(blind.effort, 'max');
  const allowed = new Set(Object.keys(packet.rubric));
  assert.deepEqual([...allowed].sort(), [...gradeOrder].sort(), 'Unknown category in the frozen rubric');
  const ratings = new Map(blind.ratings.map(item => [item.id, item]));
  const ids = packet.tasks.map(task => task.id).sort();
  assert.equal(new Set(ids).size, ids.length, 'Duplicate task in the blind packet');
  assert.equal(ratings.size, blind.ratings.length, 'Duplicate blind rating');
  assert.deepEqual([...ratings.keys()].sort(), ids, 'Blind review does not cover the frozen packet');
  assert.deepEqual(Object.keys(editorial.grades).sort(), ids, 'Editorial assessment does not cover the frozen packet');
  const changes = decisions.decisions;
  assert.ok(Object.keys(changes).every(id => ratings.has(id)), 'Decision refers to an unknown task');

  const rows = packet.tasks.map(task => {
    const first = editorial.grades[task.id];
    const second = ratings.get(task.id);
    const resolution = changes[task.id];
    assert.ok(allowed.has(first) && allowed.has(second.grade), 'Invalid original grade for ' + task.id);
    assert.ok(second.note?.trim() && second.sources?.length, 'Blind assessment is missing evidence for ' + task.id);
    assert.ok(second.sources.every(url => task.sources.some(source => source.url === url)), 'Blind source outside packet for ' + task.id);
    if (first !== second.grade) assert.ok(resolution, 'Missing adjudication for ' + task.id);
    if (resolution) {
      assert.ok(allowed.has(resolution.grade) && resolution.note?.trim(), 'Incomplete decision for ' + task.id);
      assert.ok(resolution.sources?.length && resolution.sources.every(source => source.title && new URL(source.url).protocol === 'https:'));
    }
    return {task, first, second, final: resolution?.grade || first, resolution};
  }).sort((a, b) => a.task.title.localeCompare(b.task.title, 'en'));
  const stats = agreementStats(rows);
  const disagreements = rows.filter(row => row.first !== row.second.grade);
  const higher = disagreements.filter(row => gradeOrder.indexOf(row.second.grade) < gradeOrder.indexOf(row.first)).length;
  const retained = disagreements.filter(row => row.final === row.first).length;
  const omitOne = rows.length < 2 ? [] : rows.map(omitted => agreementStats(rows.filter(row => row !== omitted)).kappa)
    .filter(Number.isFinite);
  const sensitivity = omitOne.length ? [Math.min(...omitOne), Math.max(...omitOne)] : [];
  return {rows, ...stats, differences: disagreements.length, higher, retained, sensitivity};
}

export function agreementSentence(review) {
  const kappa = review.kappa === null ? 'is undefined because both passes used only one grade' : '= ' + review.kappa.toFixed(2);
  return 'Before the editor resolved disagreements, the two passes agreed on ' + review.matches + ' of ' +
    review.rows.length + ' skills (' + percent.format(review.observed) + '). Unweighted Cohen’s κ ' + kappa +
    ', with ' + percent.format(review.expected) + ' agreement expected from the two grade distributions.';
}

export function adjudicationSentence(review) {
  return 'Astra Max gave a higher grade in ' + review.higher + ' of ' + review.differences +
    ' disagreements. The editor who assigned the initial grades settled them and kept the initial grade in ' +
    review.retained + ' of ' + review.differences + ' cases in Edition 3.1.';
}

export function gradeReviewPage(review, css) {
  const root = '../../';
  const rows = review.rows.map(({task, first, second, final, resolution}) => `<tr id="rating-${escape(task.id)}"><th scope="row"><a href="${root}skills/${escape(task.id)}/#verdict">${escape(task.title)}</a>${resolution ? `<div class="no-print"><a href="#${escape(task.id)}" aria-label="Read the grading decision for ${escape(task.title)}">Grading decision</a></div>` : ''}</th>
<td data-label="Initial editorial">${escape(first)}</td><td data-label="Astra Max">${escape(second.grade)}</td><td data-label="Edition 3.1">${escape(final)}</td></tr>`).join('\n');
  const margins = review.margins.map(({grade, editorial, model}) => `<tr><th scope="row">${escape(grade)}</th><td data-label="Initial editorial">${editorial}</td><td data-label="Astra Max">${model}</td></tr>`).join('\n');
  const sensitivity = review.sensitivity.length
    ? `Leaving out one skill at a time gives κ values from ${review.sensitivity[0].toFixed(2)} to ${review.sensitivity[1].toFixed(2)}.` : '';
  const decisions = review.rows.filter(row => row.resolution).map(({task, first, second, final, resolution}) => {
    const citations = resolution.sources.map(source => `<a href="${escape(source.url)}">${escape(source.title)}</a>`).join(' · ');
    const correction = task.id === 'monitor-ai' ? `<p id="edition-3-2"><strong>Edition 3.2 correction.</strong> The editor returned this skill to <strong>No direct evidence</strong>. Anthropic reports which classifier better matched one researcher’s judgments, but gives no agreement rate or exact validation sample size. Its card now serves as a usage signal. <a href="${root}skills/monitor-ai/#verdict">Read the updated skill and sources →</a></p>` : '';
    return `<article id="${escape(task.id)}" class="public-source"><h3>${escape(task.title)}</h3>
<p>Initial editorial <strong>${escape(first)}</strong> · Astra Max <strong>${escape(second.grade)}</strong> · Edition 3.1 <strong>${escape(final)}</strong></p>
<p><strong>Blinded model assessment.</strong> ${escape(second.note)}</p><p><strong>Edition 3.1 decision.</strong> ${escape(resolution.note)}</p><p>${citations}</p>${correction || `<p class="no-print"><a href="${root}skills/${escape(task.id)}/#verdict">Read the current skill profile →</a></p>`}</article>`;
  }).join('\n');
  const description = agreementSentence(review);
  const body = `<main id="content" class="public-main"><div class="public-reading">
<nav class="publication-actions" aria-label="Return to methods"><a href="${root}#methods/rubric">← Back to the grading rubric</a></nav>
<p class="eyebrow">Editorial record · Edition 3.1 · 11 December 2026</p>
<h1>${checkTitle}</h1><p class="lead">${escape(description)}</p>
<p>${escape(adjudicationSentence(review))} <a href="#edition-3-2">See the subsequent correction in Edition 3.2 →</a></p>
<p>The first assessment was fixed before commissioning the second. It already incorporated the editorial change from B to C for job mapping and retained B for generating and testing survey items. A fresh GPT-6.2 Astra session at maximum reasoning effort received 22 task definitions in shuffled order, the published grading rubric and citations to the original studies. Its packet omitted the atlas grades, recommendations, summaries and reviewer feedback.</p>
<p>Both passes used the same selected literature. These figures describe consistency on the atlas’s 22 skills. The second assessment came from a model. <a href="https://github.com/lstehlik2809/people-analytics-ai-atlas/tree/c1f5498af6d28219ca94f435c65994e765141bed/reviews/2026-12-11-grades">Original frozen inputs →</a></p>
<details id="agreement-calculation"><summary>How the agreement was calculated</summary>
<table class="directory-table"><caption>Grades assigned before the editor resolved disagreements</caption><thead><tr><th scope="col">Grade</th><th scope="col">Initial editorial</th><th scope="col">Astra Max</th></tr></thead><tbody>${margins}</tbody></table>
<p>Each skill counts once. Exact agreement is the share of identical grades. Expected agreement is the sum, across grades, of the editorial share multiplied by the model share. Unweighted κ divides the difference between observed and expected agreement by one minus expected agreement. Each mismatch has equal weight.</p>
<p>${escape(sensitivity)} The range shows how much individual tasks influence the result for this set of skills.</p></details>
<nav class="publication-actions" aria-label="Review records"><a href="#decisions">Grading decisions</a><a href="#all-ratings">All 22 grades</a>
<a href="blind-packet.json" download>Blind packet</a><a href="editorial-grades.json" download>Frozen editorial grades</a><a href="blind-ratings.json" download>Blinded model grades and evidence notes</a><a href="decisions.json" download>Edition 3.1 decisions</a></nav>
<section id="decisions"><h2>Edition 3.1 grading decisions</h2><p>Each disagreement is recorded below. The two skills flagged for regrading are included even when the assessments agreed.</p>${decisions}</section>
<section id="all-ratings"><h2>All 22 grades in Edition 3.1</h2><table class="directory-table"><thead><tr><th scope="col">Skill</th><th scope="col">Initial editorial</th><th scope="col">Astra Max</th><th scope="col">Edition 3.1</th></tr></thead><tbody>${rows}</tbody></table></section>
<p><a href="${root}#methods/rubric">See the grading rubric and source definitions →</a></p></div></main>`;
  return documentPage({title: checkTitle, description, path: gradeReviewPath, root, css, body});
}
