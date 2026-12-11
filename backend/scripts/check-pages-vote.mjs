import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const pages = 'https://lstehlik2809.github.io/people-analytics-ai-atlas/';

export async function checkPagesVote(api, ballot) {
  const [[skillId, answer]] = Object.entries(ballot.ratings);
  const browser = await chromium.launch({
    channel:'chrome',
    env:{HOME:process.env.HOME, PATH:process.env.PATH, LANG:'en_US.UTF-8'}
  });
  try {
    const voter = await browser.newPage();
    await voter.addInitScript(id => {
      Object.defineProperty(crypto,'randomUUID',{value:() => id});
    }, ballot.submissionId);
    await voter.goto(pages + '#survey/' + skillId);
    const skill = voter.locator('#rate-' + skillId);
    await skill.locator('[data-field="cases"]').selectOption(String(answer.cases));
    await skill.locator('[data-field="assisted"]').selectOption(String(answer.assisted));
    await skill.locator('[data-field="review"]').selectOption(answer.review);
    const submitted = voter.waitForResponse(response => response.url() === api + '/api/responses' &&
      response.request().method() === 'POST');
    await voter.locator('#submit').click();
    const response = await submitted;
    assert.equal(response.status(),200);
    assert.deepEqual(response.request().postDataJSON(),ballot);
    assert.deepEqual(await response.json(),{ok:true});
    await voter.waitForURL(pages + '#results/' + skillId);
    await voter.locator('.bench-receipt').waitFor();
    console.log('The published form displayed the personal receipt after a confirmed write.');

    // A separate browser context receives only the thresholded aggregate, without the voter's receipt.
    const observer = await browser.newPage();
    const liveRead = observer.waitForResponse(res => {
      const url = new URL(res.url());
      return url.origin === api && url.pathname === '/api/results' && url.searchParams.get('version') === '3';
    });
    await observer.goto(pages + '#results/' + skillId);
    const publicResponse = await liveRead;
    assert.equal(publicResponse.status(),200);
    const outcome = (await publicResponse.json()).skills[skillId];
    assert.ok(['available','suppressed'].includes(outcome.state));
    const chart = observer.locator('#result-view .bench-group[data-outcome]').first();
    await observer.waitForFunction(state =>
      document.querySelector('#result-view .bench-group[data-outcome]')?.dataset.outcome === state, outcome.state);
    assert.ok(await chart.isVisible());
    assert.equal(await observer.locator('.bench-receipt').first().isVisible(),false);
    if (outcome.state === 'suppressed') {
      assert.equal(outcome.counts,null);
      assert.equal(outcome.n,null);
    } else {
      assert.ok(outcome.n >= 10);
      assert.ok(outcome.counts[2] >= 1);
    }
    console.log('A second visitor received and saw the expected public disclosure state.');
  } finally {
    await browser.close();
  }
}
