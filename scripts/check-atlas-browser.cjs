// Exercise the built site entirely through local files and simulated poll responses.
// See README for the optional playwright-core dependency and browser path.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright-core');

const root = path.resolve(__dirname, '..');
const site = 'https://atlas.test/people-analytics-ai-atlas/';
const skill = 'query-hr-data';
const poll = {version: 4, threshold: 5};

function report(yes) {
  const hidden = {state: 'suppressed', n: null, counts: null};
  const available = {state: 'available', n: 5};
  const pending = {...hidden, n: 4};
  const empty = {state: 'empty', n: 0, counts: null};
  return {
    version: poll.version, threshold: poll.threshold, policy: empty,
    submissions: yes === null ? pending : available,
    skills: {
      [skill]: {
        ...(yes === null ? pending : {...available, counts: {yes, no: 5 - yes}}),
        outcome: yes === 0 ? empty : hidden, reason: hidden, notRecent: empty
      }
    }
  };
}

async function check(browser, width) {
  const page = await browser.newPage({viewport: {width, height: 800}, serviceWorkers: 'block'});
  const errors = [];
  const writes = [];
  let yes = null;
  const delayed = Promise.withResolvers();
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  // Every request ends here. No routes pass through to the network.
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/results' && request.method() === 'GET') return route.fulfill({json: report(yes)});
    if (url.pathname === '/api/responses' && request.method() === 'POST') {
      writes.push(request.postDataJSON());
      await delayed.promise;
      yes = 1;
      return route.fulfill({json: {ok: true}});
    }
    if (!url.href.startsWith(site) || request.method() !== 'GET') return route.abort();
    const file = path.resolve(root, url.href.slice(site.length) || 'index.html');
    assert.ok(file.startsWith(root + path.sep));
    return route.fulfill({path: file});
  });

  await page.clock.install();
  await page.goto(site + '#map?view=competencies');
  await page.locator('#dimension-title').waitFor();
  assert.equal(await page.locator('nav [data-nav=map]').innerText(), 'Task map');
  assert.match(await page.locator('#map-scope').textContent(), /32 tasks/);
  await page.locator('#view-workflow').click();
  await page.locator('#compare-checked').click();
  await page.locator('#matrix-scope', {hasText: '3 of 32 tasks'}).waitFor();
  assert.deepEqual((await page.locator('#matrix-rows tr').evaluateAll(rows => rows.map(r => r.dataset.id))).sort(),
    ['query-hr-data', 'validate-data', 'write-analysis-code']);
  await page.goto(site + '#map?view=competencies');
  const picker = page.locator('.dimension-toggle');
  if (await picker.isVisible()) await picker.click();
  await page.locator('[data-dimension="insights"]').click();
  const dashboard = page.locator('.dimension-task[data-skill="validate-dashboards"]');
  await dashboard.waitFor();
  const selection = page.url();
  await dashboard.click();
  await page.locator('#skill-title').waitFor();
  assert.match(await page.locator('#return-label').innerText(), /Back to Data Insights & Decision Support/);
  await page.locator('.skill-main-actions [href^="#pilot"]').click();
  await page.locator('.pilot-plan').waitFor();
  await page.locator('#context-return').click();
  await page.locator('.evidence-summary').waitFor();
  await page.locator('#context-return').click();
  await page.locator('.dimension-task[data-skill="validate-dashboards"]:focus').waitFor();
  assert.equal(page.url(), selection);
  await page.locator('.dimension-intro a').click();
  const sources = page.locator('#method-workflow #frameworks');
  const mapping = sources.locator('#method-competencies');
  await mapping.locator('a').first().waitFor();
  assert.ok(await mapping.evaluate(node => node === document.activeElement));
  assert.equal(await page.locator('#methods a[href*="/blog/people-analytics/#Starting"]').count(), 1);
  assert.match(await sources.locator('.source').filter({has: page.locator('a[href*="/blog/people-analytics/#Starting"]')}).innerText(), /global and cultural awareness/);
  const model = require('../evidence.json').frameworks.find(item => item.url.includes('/hr-competency-model/'));
  assert.equal(await mapping.locator('a').first().getAttribute('href'), model.url);
  assert.equal(await page.locator('#methods a[href="' + model.url + '"]').count(), 1);
  assert.equal(await mapping.locator('a[href$="#h-detailed-skills-description"]').count(), 2);
  assert.match(await mapping.innerText(), /HR Technology & Analytics/);
  await mapping.locator('a[href*="dimension=analytics"]').click();
  await page.locator('#dimension-title', {hasText: 'People Analytics & Data Science'}).waitFor();
  await page.goBack();
  await mapping.waitFor();
  await page.locator('#context-return').click();
  await dashboard.waitFor();
  assert.equal(page.url(), selection);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.goto(site + '#map?view=matrix&area=data&sort=-skill');
  const matrix = page.url();
  const search = page.locator('#task-search');
  await search.fill('data');
  assert.ok(await page.locator('[data-search-hit]').count() > 6);
  await search.fill('SQL');
  await search.press('Enter');
  await page.locator('#skill-title').waitFor();
  assert.match(await page.locator('#context-return').innerText(), /Back to search results/);
  assert.ok(!page.url().includes('SQL'));
  await page.locator('.grade-explanation summary').click();
  assert.match(await page.locator('.grade-explanation').innerText(), /Visier/);
  assert.match(await page.locator('.evidence-coverage').innerText(), /3 evaluations/);
  assert.ok((await page.locator('.editorial-check').innerText()).includes('Example of use'));
  await page.locator('.evidence-coverage button').click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'skill-sources');
  await page.locator('#context-return').click();
  await page.locator('[data-search-hit]:focus').waitFor();
  assert.equal(page.url(), matrix);
  assert.equal(await search.inputValue(), 'SQL');
  await page.keyboard.press('Escape');
  assert.equal(await search.inputValue(), '');
  assert.ok(await page.locator('.matrix-scroll').evaluate(el => el.scrollWidth === el.clientWidth));
  const signal = page.locator('#matrix-rows [data-signal="' + skill + '"]');
  await signal.filter({hasText: '4 answers'}).waitFor();
  await page.locator('#matrix-rows tr[data-id="' + skill + '"] .matrix-skill').click();

  // First entry builds the poll asynchronously. Returning reuses the existing rows.
  for (const visit of ['first', 'repeat']) {
    await page.locator('nav [data-nav=survey]').click();
    const row = page.locator('#rate-' + skill + ':focus');
    await row.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const gap = await row.evaluate(el => el.getBoundingClientRect().top -
      document.querySelector('.poll-pinned').getBoundingClientRect().bottom);
    assert.ok(gap >= 0, visit + ' poll visit at ' + width + ' px: row hidden by ' + -gap + ' px');
    if (visit === 'first') {
      assert.equal(await row.locator('.poll-scope').isVisible(), false);
      await page.locator('.poll-descriptions input').check();
      assert.equal(await page.locator('#survey .poll-scope:visible').count(), 32);
      assert.equal(writes.length, 0);
    }
    await page.locator('#context-return').click();
    await page.locator('#skill-title').waitFor();
  }

  await page.locator('.quick-poll .poll-uses [data-value=yes]').first().click();
  await page.locator('.quick-poll .poll-outcome [data-value=light-edits]').first().click();
  await page.locator('.poll-thanks a').click();
  await page.locator('.bench-skill .bench-state').first().waitFor();
  assert.equal(await page.locator('#result-skill option').first().textContent(), 'All tasks');
  assert.equal(await page.locator('.bench-toolbar .bench-links a').textContent(), 'Answer for this task');
  assert.equal(await page.locator('.bench-headline').count(), 0);
  assert.match(await page.locator('.bench-skill > .bench-state').innerText(), /4 answers so far. 1 more/);
  assert.equal(await page.locator('.bench-group').count(), 0);
  assert.match(await page.locator('.bench-research').innerText(), /C · Indirect evaluation/);
  assert.match(await page.locator('.bench-research a').last().getAttribute('href'), /^#pilot\/query-hr-data/);
  await page.locator('.bench-heading a').click();
  await page.locator('.bench-pending li', {hasText: '4 answers so far'}).waitFor();
  await page.locator('.bench-pending a').click();
  await page.locator('.bench-skill').waitFor();
  delayed.resolve();
  await page.locator('.bench-headline strong', {hasText: /^20%$/}).waitFor();
  assert.match(await page.locator('.bench-skill').innerText(), /1 of 5 responses · 95% Bayesian credible interval 2.3% to 62.9%/);
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].ratings, {[skill]: {used: 'yes', outcome: 'light-edits'}});
  assert.equal(await page.locator('#results .poll-status').getAttribute('data-state'), 'saved');
  yes = 0;
  await page.clock.fastForward(31000);
  await page.locator('.bench-headline strong', {hasText: /^0%$/}).waitFor();
  assert.deepEqual(await page.locator('.bench-skill > table tbody .bench-count').allTextContents(), ['0', '5']);
  await page.locator('.bench-heading a').click();
  await page.locator('.bench-point').waitFor();
  assert.equal(await page.locator('.bench-overview-table tbody tr').count(), 1);
  assert.match(await page.locator('.bench-use').innerText(), /95% credible interval <0.1% to 37.9%/);
  yes = 5;
  await page.clock.fastForward(31000);
  await page.locator('.bench-use strong', {hasText: /^100%$/}).waitFor();
  assert.match(await page.locator('.bench-use').innerText(), /95% credible interval 62.1% to >99.9%/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Passed competency mapping, search, return navigation, delayed save, refresh and disclosure at ' + width + ' px.');
}

async function checkSampling(browser, entry, width) {
  const page = await browser.newPage({viewport:{width, height:560}, serviceWorkers:'block'});
  page.setDefaultTimeout(7500);
  const errors = [], writes = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/results') return route.fulfill({json:report(null)});
    if (url.pathname === '/api/responses' && request.method() === 'POST') {
      writes.push(request.postDataJSON());
      return route.fulfill({json:{ok:true}});
    }
    if (!url.href.startsWith(site) || request.method() !== 'GET') return route.abort();
    const file = path.resolve(root, url.href.slice(site.length) || 'index.html');
    assert.ok(file.startsWith(root + path.sep));
    return route.fulfill({path:file});
  });
  const order = require('../evidence.json').areas.flatMap(area => area.skills.map(task => task.id));
  const checkOrder = async () => {
    await page.locator('#rate-' + skill).waitFor();
    assert.equal(await page.locator('#survey .poll-random').count(), 0);
    const tasks = await page.locator('#survey .poll-question[data-skill]').evaluateAll(nodes => nodes.map(n => n.dataset.skill));
    assert.equal(tasks.length, 32);
    assert.deepEqual(tasks, order);
  };
  const earlier = {};
  if (entry === 'survey') {
    await page.goto(site + '#survey/' + skill);
    await checkOrder();
    for (const id of ['design-surveys', 'monitor-ai']) {
      await page.locator('#rate-' + id + ' [data-value=not-recent]').click();
      earlier[id] = 'self_selected';
      await checkOrder();
    }
    await page.locator('.poll-page .poll-status[data-state="saved"]').waitFor();
    const sample = writes.at(-1).sampling;
    assert.equal(sample.entry, 'survey');
    assert.deepEqual(sample.assigned, []);
    assert.deepEqual(sample.shown, []);
    assert.deepEqual(sample.sources, earlier);
    await page.reload();
    await checkOrder();
  }
  const first = page.locator('.quick-poll .poll-question[data-skill="' + skill + '"]');
  const panel = page.locator('.quick-poll .poll-random');
  const offer = panel.locator('.poll-question');
  const ids = () => offer.evaluateAll(nodes => nodes.map(node => node.dataset.skill));
  const saved = () => page.locator('.quick-poll .poll-status[data-state="saved"]').waitFor();
  await page.goto(site + '#map/' + skill);
  await first.locator('[data-value=yes]').click();
  await first.locator('[data-value=light-edits]').click();
  await panel.waitFor();
  const drawn = await ids();
  assert.equal(new Set(drawn).size, 3);
  assert.ok(!drawn.includes(skill));
  assert.ok(drawn.every(id => !Object.hasOwn(earlier, id)));
  await saved();
  const initial = writes.at(-1);
  assert.deepEqual(initial.sampling.assigned, drawn);
  assert.equal(initial.sampling.entry, 'skill');
  assert.equal(initial.sampling.anchor, skill);
  assert.deepEqual(initial.sampling.sources, {...earlier, [skill]:'self_selected'});
  assert.ok(!initial.sampling.shown.includes(drawn[2]));
  await offer.first().locator('.poll-uses').evaluate(el => el.scrollIntoView({block:'center'}));
  await page.waitForFunction(id => JSON.parse(sessionStorage.getItem('atlas-quick-poll-v4')).sampling.shown.includes(id), drawn[0]);
  await saved();
  assert.ok(writes.at(-1).sampling.shown.includes(drawn[0]));
  assert.equal(writes.at(-1).ratings[drawn[0]], undefined);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await offer.nth(1).locator('[data-value=not-recent]').click();
  await saved();
  const last = writes.at(-1);
  assert.equal(last.sampling.sources[drawn[1]], 'randomly_assigned');
  assert.equal(last.ratings[drawn[1]].used, 'not-recent');
  assert.ok(last.sampling.shown.includes(drawn[1]));
  await page.reload();
  await panel.waitFor();
  assert.deepEqual(await ids(), drawn);
  assert.equal(await offer.nth(1).locator('[data-value=not-recent]').getAttribute('aria-pressed'), 'true');
  if (entry === 'skill') await panel.locator('.poll-skip').click();
  await page.goto(site + '#survey');
  await checkOrder();
  await page.locator('#rate-' + drawn[0] + ' [data-value=no]').click();
  await page.locator('#rate-' + drawn[1] + ' [data-value=yes]').click();
  await page.locator('.poll-page .poll-status[data-state="saved"]').waitFor();
  await checkOrder();
  const edited = writes.at(-1);
  assert.equal(edited.sampling.sources[drawn[0]], 'self_selected');
  assert.equal(edited.sampling.sources[drawn[1]], 'randomly_assigned');
  assert.equal(edited.ratings[drawn[1]].used, 'yes');
  assert.deepEqual(edited.sampling.assigned, drawn);
  assert.equal(edited.ratings[drawn[2]], undefined);
  assert.ok(writes.every((item,i) => item.submissionId === initial.submissionId &&
    (!i || item.sampling.revision > writes[i-1].sampling.revision)));
  await page.reload();
  await checkOrder();
  await page.goto(site + '#map/' + skill);
  await first.waitFor();
  if (entry === 'skill') assert.equal(await panel.count(), 0);
  else assert.deepEqual(await ids(), drawn.slice(1));
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Passed stable Quick poll order, card-only offers, reload and first-answer sources starting in ' + entry + ' at ' + width + ' px.');
}

async function run() {
  const options = process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'};
  const browser = await chromium.launch(options);
  try {
    for (const width of [320, 1440]) await check(browser, width);
    await Promise.all([checkSampling(browser, 'skill', 320), checkSampling(browser, 'survey', 1440)]);
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
