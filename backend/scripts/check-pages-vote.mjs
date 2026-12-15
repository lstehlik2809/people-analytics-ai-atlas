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
    await voter.goto(pages + '#map/' + skillId);
    const poll = voter.locator('.quick-poll');
    await poll.waitFor({timeout:15000});
    const submitted = voter.waitForResponse(response => response.url() === api + '/api/responses' &&
      response.request().method() === 'POST');
    // Both taps fall within the poll's settling delay, so they arrive as one ballot.
    await poll.locator('.poll-uses [data-value="' + answer.used + '"]').click();
    await poll.locator('.poll-outcome [data-value="' + answer.outcome + '"]').click();
    const response = await submitted;
    assert.equal(response.status(),200);
    const sent = response.request().postDataJSON();
    const {sampling, ...original} = sent;
    assert.deepEqual(original, ballot);
    assert.equal(sampling.anchor, skillId);
    assert.equal(sampling.assigned.length, 3);
    assert.equal(sampling.sources[skillId], 'self_selected');
    assert.deepEqual(await response.json(),{ok:true});
    await poll.locator('.poll-status', {hasText:'Saved anonymously'}).waitFor();
    await poll.locator('.poll-random .poll-question').first().waitFor();
    console.log('The published skill page saved the quick-poll answer and offered random tasks.');

    // A separate browser context receives only the thresholded aggregate.
    const observer = await browser.newPage();
    const liveRead = observer.waitForResponse(res => {
      const url = new URL(res.url());
      return url.origin === api && url.pathname === '/api/results' && url.searchParams.get('version') === '4';
    });
    await observer.goto(pages + '#results/' + skillId);
    const publicResponse = await liveRead;
    assert.equal(publicResponse.status(),200);
    const outcome = (await publicResponse.json()).skills[skillId];
    assert.ok(['available','suppressed'].includes(outcome.state));
    await observer.locator('#result-view .bench-skill').waitFor();
    assert.equal(await observer.locator('.bench-personal').count(),0);
    if (outcome.state === 'suppressed') {
      assert.equal(outcome.counts,null);
      assert.ok(outcome.n > 0 && outcome.n < 5);
      assert.match(await observer.locator('.bench-skill > .bench-state').innerText(), new RegExp('^' + outcome.n + ' answers? so far'));
    } else {
      assert.ok(outcome.n >= 5);
      assert.ok(outcome.counts.yes >= 1);
    }
    console.log('A second visitor received and saw the expected public disclosure state.');
    return sent;
  } finally {
    await browser.close();
  }
}
