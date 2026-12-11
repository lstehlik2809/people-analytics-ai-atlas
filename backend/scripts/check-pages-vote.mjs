import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const pages = 'https://lstehlik2809.github.io/people-analytics-ai-atlas/';

async function waitForCount(page, score, minimum) {
  await page.waitForFunction(({score, minimum}) => {
    const row = document.querySelectorAll('#result-view tbody tr')[score - 1];
    return row && Number(row.querySelector('td.bench-count').textContent) >= minimum;
  }, {score, minimum}, {timeout: 40000});
}

export async function checkPagesVote(api, ballot, before) {
  const [[skillId, score]] = Object.entries(ballot.ratings);
  const expected = (before.skills[skillId].counts?.[score - 1] ?? 0) + 1;
  const browser = await chromium.launch({
    channel: 'chrome',
    env: {HOME: process.env.HOME, PATH: process.env.PATH, LANG: 'en_US.UTF-8'}
  });
  try {
    const observer = await browser.newPage();
    await observer.goto(pages + '#results/' + skillId);
    await observer.locator('#result-view .bench-n').waitFor();

    const voter = await browser.newPage();
    await voter.addInitScript(id => {
      Object.defineProperty(crypto, 'randomUUID', {value: () => id});
    }, ballot.submissionId);
    await voter.goto(pages + '#survey/' + skillId);
    await voter.locator('#rate-' + skillId + ' input[value="' + score + '"] + span').click();
    await voter.locator('#review-question select').selectOption(ballot.review);
    const post = voter.waitForResponse(response => response.url() === api + '/api/responses' &&
      response.request().method() === 'POST');
    const started = Date.now();
    await voter.locator('#submit').click();
    const response = await post;
    assert.equal(response.status(), 200);
    assert.deepEqual(response.request().postDataJSON(), ballot);
    await voter.waitForURL(pages + '#results/' + skillId);
    await waitForCount(voter, score, expected);
    assert.ok(await voter.locator('.bench-receipt').isVisible());
    const voterMs = Date.now() - started;

    await observer.bringToFront();
    await waitForCount(observer, score, expected);
    assert.equal(await observer.locator('.bench-receipt').isVisible(), false);
    console.log(`Published form showed the vote in ${voterMs} ms. An independent visitor saw it in ${Date.now() - started} ms without reloading or voting.`);
  } finally {
    await browser.close();
  }
}
