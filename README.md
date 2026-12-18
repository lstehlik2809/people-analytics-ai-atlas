# People Analytics AI Atlas

The atlas helps a People Analytics practitioner decide where to use generative assistance, what to pilot, and which outputs need an independent check. Edition 4.2 covers 32 tasks in six areas, with 93 task–source placements from 83 distinct publications and 28 worked feasibility pilots. All 23 tasks marked “Pilot first” have a plan and an editable worksheet. The latest update was on 18 December 2026. [Open the atlas](https://lstehlik2809.github.io/people-analytics-ai-atlas/)

## Evidence and reuse

Find a task by name or by a familiar phrase such as “exit interviews”. Search runs in the browser, and returning from a task restores the selection without putting the query in the URL. The workflow lets practitioners start with a work area. From scoping, it branches into workforce data and employee listening, then moves through analysis to delivery. Governance spans the project. Choosing an area reveals its tasks. Switch to the comparison table to sort by evidence grade, recommendation, risk, reported AI use or pilot availability. Open the recommendation to read the verdict. Grades account for task fit, study design, measured outcomes and who evaluated the work. On every source card, `vendorAuthored` records the credited vendor affiliations and `developerEvaluated` records whether a developer tested their own tool or method in the cited comparison. The schema defines both fields, and the Methods table shows their overlap. [Read the rubric](https://lstehlik2809.github.io/people-analytics-ai-atlas/#methods/rubric)

### AIHR specialist competencies

Erik van Vulpen’s People Analytics guide lists business acumen, communication and consultation, HR expertise, data analysis, and global and cultural awareness. The atlas uses these five skills to check its coverage of practitioner work. [AIHR’s guide, updated May 2026](https://www.aihr.com/blog/people-analytics/#Starting)

The [People Analytics & Data Science view](https://lstehlik2809.github.io/people-analytics-ai-atlas/#map?view=competencies&dimension=analytics) groups tasks using the specialist dimensions in [AIHR’s fourth T-Shaped HR Competency Model](https://www.aihr.com/hr-competency-model/#specialist_skills). On AIHR, select **HR Technology & Analytics** to find the **People Analytics & Data Science** row. The specialist section opens on Awareness and Attraction. AIHR also publishes detailed skills for [People Analytics Head](https://www.aihr.com/blog/people-analytics-head/#h-detailed-skills-description) and [HR Data Scientist](https://www.aihr.com/blog/hr-data-scientist/#h-detailed-skills-description). These role profiles provide examples of what practitioners do.

The atlas covers all ten dimensions in HR Technology & Analytics plus three from other domains. HR Tech Platforms & Strategy is shown as outside scope. AIHR provides the labels. The mapping reflects our reading of the work. The studies on the individual tasks support the evidence grades.

Each task’s first `competencyLinks` entry gives its primary dimension and rationale. Further entries are related dimensions. The [mapping CSV](https://lstehlik2809.github.io/people-analytics-ai-atlas/downloads/competencies.csv) includes one row per link and one scope note. Join its `taskId` to `task_id` in the evidence table. To count each task once, keep primary links only. The CSV headers now use `task` in place of `skill`. The JSON field `skills`, poll identifiers and existing profile URLs remain stable.

[Edition 4.2 review](reviews/2026-12-18.md) documents the evidence corrections, revised pilot decision rules and interaction changes. Every task has a grade rationale. The display label “No assistance study” corresponds to the original “No direct evidence” data key. Published poll results accumulate across visits, with recency relative to each response.

Edition 4.1 added workforce data exploration, quantitative survey analysis, survey scale structure, study planning and cost-benefit modelling. The five cards draw on 11 additional publications. Three summaries rely on abstracts as marked on the cards. All five grades are C and have not undergone a second blind review. The previous 27 tasks retain their poll IDs and relative order.

Edition 4.0 added five tasks and 14 publications. The 22 previous grades, recommendations, IDs and quick-poll responses are unchanged. The five additional tasks use the same v4 poll and disclosure thresholds. Earlier survey versions retain their original task lists.

### How current is the evidence?

Edition 3.4 added ten publications and checked the applicability of each cited finding on 11 December 2026. A targeted search and review of selected primary studies informed the update. The original grades and recommendations remain unchanged. The source cards and CSV explain the label for each finding. A study may test a recent tool and provide only indirect evidence for a PA task.

- **Current** identifies a 2026 system or data window. An unverified exact run date remains explicit.
- **Historical** places estimates in the original product, model or benchmark setting.
- **Enduring** identifies a method or risk worth checking again as systems change.
- **Refresh needed** flags a limitation in timing, tool version or applicability that warrants a new check.

When selecting a freshness filter, a task qualifies if any cited source carries the label. [Current evaluations](https://lstehlik2809.github.io/people-analytics-ai-atlas/#map?view=matrix&freshness=current-evaluations) additionally requires the assistance role. Usage reports, background and risk findings do not qualify on their own. Labels are editorial judgments at the review date. Revisit them each quarter and after major changes in tools or evaluation protocols. Check the original study, model, input period, comparison group and outcome before changing a label. The link checker tests availability only.

### Grading history

The five additional tasks in Edition 4.0 were reviewed separately using the same rubric. The second Astra Max session received the tasks and citations without the editorial grades. Both passes assigned C to all five. Cohen’s κ is undefined for identical constant ratings. The [review inputs](reviews/2026-12-11-new-skills/blind-packet.json), [first grades](reviews/2026-12-11-new-skills/editorial-grades.json) and [second reading](reviews/2026-12-11-new-skills/blind-ratings.json) are separate from the historical 22-skill comparison.

Edition 3.1 included a consistency check between two AI-assisted assessments. A fresh Astra Max session graded all 22 tasks from the rubric and source citations. The published record compares the frozen grades before the editor settled disagreements. It includes exact agreement, unweighted Cohen’s κ, the grade frequencies and each decision. Edition 3.2 returned *Measure AI use and impact* to *No direct evidence*. The original inputs and Edition 3.1 decisions remain available in `reviews/2026-12-11-grades/`. [Consistency check](https://lstehlik2809.github.io/people-analytics-ai-atlas/reviews/2026-12-11-grades/) · [Release history](https://lstehlik2809.github.io/people-analytics-ai-atlas/#methods/history)

The printable directory and task profiles work without JavaScript. Each profile has a permanent URL and its own social preview. The release includes an evidence CSV, JSON Schema, editable pilot worksheets and task-specific checklists. Use the tagged source data to reproduce this edition. [Printable directory](https://lstehlik2809.github.io/people-analytics-ai-atlas/skills/) · [CSV](https://lstehlik2809.github.io/people-analytics-ai-atlas/downloads/evidence.csv) · [Tagged dataset](https://github.com/lstehlik2809/people-analytics-ai-atlas/blob/atlas-2026-12-18-v4.2/evidence.json)

## Quick poll

Version 4 is an optional poll embedded on each task page. It asks about the last time the respondent did the task: did they use generative AI? “Yes” leads to an optional question on how the output held up (usable with light edits, needed substantial fixes, had an error caught before use, not usable). “No” leads to an optional main reason (not allowed or too sensitive, not useful, didn’t think of it or no tool). The response “I haven’t done this task in the past 3 months” is stored separately and excluded from the share. The first new answer on a task card in a tab triggers an optional random sample of up to three other unanswered tasks. The visitor can skip the entire group. The optional workplace question asks whether the respondent can use generative AI with employee data at work. The Quick poll page always lists all 32 tasks in workflow order and never draws extra tasks.

The [sampling notes](backend/README.md#random-follow-ups-and-nonresponse) explain how to distinguish a draw, a visible question, a direct response and an answer elsewhere. The private [analysis query](backend/scripts/poll-sampling.sql) counts these separately. The public report pools both routes. Random prompts can broaden coverage, but people still choose whether to participate.

Every task gets the same last-occasion question. Different volunteers can answer each task, so differences between tasks may reflect who responded. “Used AI last time” is the share of respondents who answered “Yes” among those who answered “Yes” or “No”, shown with a 95% equal-tailed Bayesian credible interval. Each task uses its own binomial model with the Jeffreys Beta(0.5, 0.5) prior. The dot shows the observed fraction. The line spans the 2.5th and 97.5th percentiles of Beta(Yes + 0.5, No + 0.5), including for unanimous responses. Results describe volunteers who visit the atlas, not PA-wide adoption, and never change an evidence grade. [Poll results](https://lstehlik2809.github.io/people-analytics-ai-atlas/#results)

The Yes/No count is visible from the first answer. A breakdown requires 5 answers to that specific question. Follow-up counts stay hidden until the parent Yes/No split is public. The tab resends the whole ballot under the same random code when a visitor revises a choice. Session storage keeps pending changes and the random code so that an interrupted save can resume after reload. Acknowledged answers trigger a new results check. Other open results views refresh every 30 seconds while visible and on return. The poll stores no profile bands, so results have no group filters.

Cloudflare D1 stores the answers, the optional workplace answer, the random draw and shown tasks, first-answer sources, the collection month and a hash of the random code in `poll_responses`. The atlas collects no names, organization identifiers, email addresses or IP addresses. A shared, per-edge burst limit guards the submission route. Repeat visits by the same person remain possible. Earlier questionnaires (versions 1–3) remain stored and aggregated separately. [Current results API](https://people-analytics-ai-atlas-survey.ludek-stehlik.workers.dev/api/results?version=4)

The poll card appears only after the live API confirms it accepts version 4. During an outage, task pages still show evidence and link to results.

## Build and verification

1. Edit the root JS, CSS, HTML or `evidence.json`. GitHub Pages serves the root of `main`. Keep published task IDs stable and register new IDs in the Worker.
2. With Node 24, Python 3 and Pillow installed, run `python3 -m pip install -r scripts/publication/requirements.txt` if needed. Run `node scripts/build-atlas.mjs` to regenerate the static pages, social images, exports and content-hashed browser assets. Commit the generated files with the sources. The build updates the marked assets and historical agreement summary in the root HTML.
3. Run `node scripts/build-atlas.mjs --check`, `node --test test/*.test.mjs` and `npm --prefix backend test`. Serve the root over HTTP for a browser check, for example with `python3 -m http.server 8000`.
4. The manual **Deploy survey to Cloudflare** workflow applies migrations, deploys the Worker and checks the public task IDs for all four questionnaires without submitting a vote. Its optional published-form check submits through GitHub Pages, tests a retry and checks a second browser session. Cleanup targets only the generated test receipt and verifies its removal in D1.

The nightly **Refresh public survey snapshot** workflow retrieves the v4 aggregate, validates disclosure before writing, and republishes a dated JSON file on Pages. If the live API is unreachable, readers can see that snapshot with its timestamp. The quarterly source-link workflow flags missing records and restricted access for the maintainer. Substantive changes to a source, grade or recommendation require editorial review.

For a browser regression check that cannot write to production, install Playwright Core in a temporary directory, then run the test with Chrome or Chromium. It serves the built files and mock results through Playwright routing. For example, on Linux with Chromium on the path use the following commands.

```sh
tools_dir=$(mktemp -d)
npm install --prefix "$tools_dir" --no-save playwright-core@1.66.0
NODE_PATH="$tools_dir/node_modules" CHROME_PATH="$(command -v chromium)" node scripts/check-atlas-browser.cjs
```

## Practitioner walkthrough

Ask a PA practitioner to choose a pilot, identify the supporting study and explain which error would stop release. Have them share the task on a phone, find its downloadable checklist, answer the quick poll for that task and two randomly offered ones, and change one answer. Then ask them to distinguish a measured zero from a withheld percentage on the results page.
