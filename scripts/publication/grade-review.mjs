import assert from 'node:assert/strict';
import {documentPage, escape} from './pages.mjs';

export const gradeReviewPath = 'reviews/2026-12-11-grades/';

export function compareGrades(packet, editorial, blind, decisions) {
  assert.equal(blind.model, 'gpt-6.2-astra');
  assert.equal(blind.effort, 'max');
  const allowed = new Set(Object.keys(packet.rubric));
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
  const matches = rows.filter(row => row.first === row.second.grade).length;
  const rate = new Intl.NumberFormat('en', {style: 'percent', maximumFractionDigits: 1}).format(matches / rows.length);
  return {rows, matches, rate};
}

export function agreementSentence(review) {
  return 'The frozen editorial assessment and the blinded Astra Max assessment assigned the same grade to ' +
    review.matches + ' of ' + review.rows.length + ' skills (' + review.rate + ' exact agreement) before adjudication.';
}

export function gradeReviewPage(review, css) {
  const root = '../../';
  const rows = review.rows.map(({task, first, second, final}) => `<tr><th scope="row"><a href="${root}skills/${escape(task.id)}/">${escape(task.title)}</a></th>
<td data-label="Editorial">${escape(first)}</td><td data-label="Blind model">${escape(second.grade)}</td><td data-label="Published">${escape(final)}</td></tr>`).join('\n');
  const decisions = review.rows.filter(row => row.resolution).map(({task, first, second, final, resolution}) => {
    const citations = resolution.sources.map(source => `<a href="${escape(source.url)}">${escape(source.title)}</a>`).join(' · ');
    return `<article id="${escape(task.id)}" class="public-source"><h3>${escape(task.title)}</h3>
<p>Editorial <strong>${escape(first)}</strong> · Blind model <strong>${escape(second.grade)}</strong> · Published <strong>${escape(final)}</strong></p>
<p><strong>Blind assessment.</strong> ${escape(second.note)}</p><p><strong>Editorial decision.</strong> ${escape(resolution.note)}</p><p>${citations}</p></article>`;
  }).join('\n');
  const description = agreementSentence(review);
  const body = `<main id="content" class="public-main"><div class="public-reading">
<p class="eyebrow">Editorial record · Edition 3.1 · 11 December 2026</p>
<h1>Evidence grade review</h1><p class="lead">${escape(description)}</p>
<p>The first assessment was fixed before commissioning the second. It already incorporated the editorial change from B to C for job mapping and retained B for generating and testing survey items. A fresh GPT-6.2 Astra session at maximum reasoning effort received 22 task definitions in shuffled order, the published grading rubric and citations to the original studies. Its packet omitted the atlas grades, recommendations, summaries and reviewer feedback.</p>
<p>Exact agreement counts matching categories, including “No direct evidence”, once per skill. Both assessments used the same selected literature. This is a measure of consistency between two AI-assisted assessments. Human inter-rater reliability has not been measured. <a href="https://github.com/lstehlik2809/people-analytics-ai-atlas/tree/c1f5498af6d28219ca94f435c65994e765141bed/reviews/2026-12-11-grades">Original frozen inputs →</a></p>
<nav class="publication-actions" aria-label="Review records"><a href="#decisions">Grading decisions</a><a href="#all-ratings">All 22 grades</a>
<a href="blind-packet.json" download>Blind packet</a><a href="editorial-grades.json" download>Frozen editorial grades</a><a href="blind-ratings.json" download>Blind ratings and evidence notes</a><a href="decisions.json" download>Final decisions</a></nav>
<section id="decisions"><h2>Grading decisions</h2><p>Each disagreement is recorded below. The two skills flagged for regrading are included even when the assessors agreed.</p>${decisions}</section>
<section id="all-ratings"><h2>All 22 grades</h2><table class="directory-table"><thead><tr><th scope="col">Skill</th><th scope="col">Editorial</th><th scope="col">Blind model</th><th scope="col">Published</th></tr></thead><tbody>${rows}</tbody></table></section>
<p><a href="${root}#methods/rubric">See the grading rubric and source definitions →</a></p></div></main>`;
  return documentPage({title: 'Evidence grade review', description, path: gradeReviewPath, root, css, body});
}
