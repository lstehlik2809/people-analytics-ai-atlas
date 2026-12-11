# People Analytics AI Atlas

The atlas covers 18 skills in six areas of People Analytics. Each skill links research findings to a concrete use case and a local check. The evidence snapshot is dated 11 December 2026. Two worked pilots cover reconciled headcount queries and manager turnover briefings. [Open the atlas](https://lstehlik2809.github.io/people-analytics-ai-atlas/)

## Live survey

Respondents rate the share of cases in which their team used generative AI over the past 90 days. The five frequency bands are 0%, above 0% to below 25%, 25% to below 50%, 50% to below 75%, and 75–100%. Skills can be skipped. Human review, PA team size, organization size and headquarters region are optional. The current frequency instrument is version 2. Earlier adoption ratings remain in version 1.

Anyone can read the results. Each skill shows its distribution, number of ratings, middle category or categories, and mean category score. Filtered skill results and human-review results require five answers to the relevant question. Two team-size groups can be compared under the same company and region filters. Visible results refresh every 15 seconds and after a confirmed submission. [See a shareable comparison](https://lstehlik2809.github.io/people-analytics-ai-atlas/#results/write-briefs?teamSize=2-5&compareTeamSize=6-15)

The Cloudflare Worker stores answers in D1 with the questionnaire version, UTC collection month and a hash of a random retry code. It does not store names, email addresses or IP addresses. A tab retains its latest confirmed assessment and any pending retry in session storage. Only public filters appear in shared URLs. [Current results API](https://people-analytics-ai-atlas-survey.ludek-stehlik.workers.dev/api/results?version=2)

## Development

- Serve the repository root over HTTP, for example with `python3 -m http.server 8000`. GitHub Pages publishes the root of `main`.
- Edit `evidence.json` for the map, source records and pilot plans. Keep published skill IDs stable. Adding a skill also requires adding its ID to the Worker.
- `map.js`, `survey.js`, `results.js` and `routes.js` implement the main views and shareable links. `app.js` connects them.
- Run `node --test test/*.test.mjs` for content and route checks. Run `npm --prefix backend test` with Node 24 for the Worker and D1 integration tests. The manual **Deploy survey to Cloudflare** workflow deploys the Worker, tests a live ballot and removes its test record. Select **Check a vote through the published GitHub Pages form** to verify the submission and automatic refresh in a second browser session.

## Practitioner walkthrough

For a usability session, ask each participant to choose a pilot, identify the supporting study, describe the comparison they would run and explain which error would stop release. Then have them open a shared skill link on a phone, rate that skill and find its live distribution.

Test the frequency and review questions independently with three cases. One reviewed AI-assisted draft in ten briefings falls in the second frequency band and qualifies for “All” reviewed. Eight AI-assisted drafts in ten with no human checks falls in the fifth band and qualifies for “None.” A team that produced no briefings should skip the skill.
