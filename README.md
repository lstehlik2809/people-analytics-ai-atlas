# People Analytics AI Atlas

The atlas helps a People Analytics practitioner decide where to use generative assistance, what to pilot, and which outputs need an independent check. Edition 3.2 covers 22 skills in six areas, with 54 skill–source placements and six worked feasibility pilots. It was reviewed on 11 December 2026. [Open the atlas](https://lstehlik2809.github.io/people-analytics-ai-atlas/)

## Evidence and reuse

The workflow lets practitioners start with a work area. From scoping, it branches into workforce data and employee listening, then moves through analysis to delivery. Governance spans the project. Choosing an area reveals its skills. Switch to the comparison table to sort by evidence grade, recommendation, risk, survey use or pilot availability. Open the recommendation to read the verdict. Grades account for task fit, study design, measured outcomes and who evaluated the work. On every source card, `vendorAuthored` records the credited vendor affiliations and `developerEvaluated` records whether a developer tested their own tool or method in the cited comparison. The schema defines both fields, and the Methods table shows their overlap. [Read the rubric](https://lstehlik2809.github.io/people-analytics-ai-atlas/#methods/rubric)

Edition 3.1 included a consistency check between two AI-assisted assessments. A fresh Astra Max session graded all 22 tasks from the rubric and source citations. The published record compares the frozen grades before the editor settled disagreements. It includes exact agreement, unweighted Cohen’s κ, the grade frequencies and each decision. Edition 3.2 returned *Measure AI use and impact* to *No direct evidence*. The original inputs and Edition 3.1 decisions remain available in `reviews/2026-12-11-grades/`. [Consistency check](https://lstehlik2809.github.io/people-analytics-ai-atlas/reviews/2026-12-11-grades/) · [Release history](https://lstehlik2809.github.io/people-analytics-ai-atlas/#methods/history)

The printable directory and skill profiles work without JavaScript. Each profile has a permanent URL and its own social preview. The release includes an evidence CSV, JSON Schema, editable pilot worksheets and skill-specific checklists. Use the tagged source data to reproduce this edition. [Printable directory](https://lstehlik2809.github.io/people-analytics-ai-atlas/skills/) · [CSV](https://lstehlik2809.github.io/people-analytics-ai-atlas/downloads/evidence.csv) · [Tagged dataset](https://github.com/lstehlik2809/people-analytics-ai-atlas/blob/atlas-2026-12-11-v3.2/evidence.json)

## Community survey

Version 3 asks about each volunteer’s own last one to five completed cases in the previous four weeks. Respondents can report the total and the AI-assisted count, no eligible work, or uncertainty. Human review is optional for each AI-assisted skill. Team size, organization size and headquarters are optional. Earlier questionnaires are stored and aggregated separately.

Each skill’s usage distribution weights each eligible response equally. The five bands describe the share of that person’s cases assisted by AI. “Any use” and “At least half” are percentages of eligible respondents. The dashboard shows their 95% Wilson intervals and the middle category or categories. The median interval inverts the Dvoretzky–Kiefer–Wolfowitz bound. Intervals assume independent responses. Results describe volunteers who visit the atlas and do not estimate PA-wide adoption. [Live results](https://lstehlik2809.github.io/people-analytics-ai-atlas/#results)

A distribution requires 10 eligible respondents overall and 20 in a filtered cohort. Human review and participation have their own denominators. A participation breakdown is also withheld when it would reveal the size of a suppressed usage group. Two cohorts can be compared on team size, company size or headquarters. The other active filters apply to both. The submitting tab immediately receives its own confirmation. Other readers see refreshed public results under the same thresholds.

Cloudflare D1 stores the answers, profile bands, collection month and a hash of a random retry code. The atlas collects no names, organization identifiers, email addresses or IP addresses. A shared, per-edge burst limit guards the submission route. Repeat submissions by the same person or company remain possible. The browser stores its most recent receipt and any pending retry in tab session storage. [Current results API](https://people-analytics-ai-atlas-survey.ludek-stehlik.workers.dev/api/results?version=3)

## Build and verification

1. Edit the root JS, CSS, HTML or `evidence.json`. GitHub Pages serves the root of `main`. Keep published skill IDs stable and register new IDs in the Worker.
2. With Node 24, Python 3 and Pillow installed, run `python3 -m pip install -r scripts/publication/requirements.txt` if needed. Run `node scripts/build-atlas.mjs` to regenerate the static pages, social images, exports and content-hashed browser assets. Commit the generated files with the sources. The build updates only its marked asset block in the root HTML.
3. Run `node scripts/build-atlas.mjs --check`, `node --test test/*.test.mjs` and `npm --prefix backend test`. Serve the root over HTTP for a browser check, for example with `python3 -m http.server 8000`.
4. The manual **Deploy survey to Cloudflare** workflow applies migrations, deploys the Worker and tests a retry. Its optional published-form check submits through GitHub Pages and checks a second browser session. Cleanup targets only the generated test receipt and verifies its removal in D1.

The nightly **Refresh public survey snapshot** workflow retrieves the unfiltered v3 aggregate, validates disclosure before writing, and republishes a dated JSON file on Pages. If the live API is unreachable, readers can see that snapshot with its timestamp. Filtered results require a live response. The quarterly source-link workflow flags missing records and restricted access for the maintainer. Substantive changes to a source, grade or recommendation require editorial review.

## Practitioner walkthrough

Ask a PA practitioner to choose a pilot, identify the supporting study and explain which error would stop release. Have them share the skill on a phone, find its downloadable checklist, report one assisted case among five, and distinguish their private receipt from the public denominator. Then ask them to compare two cohorts and distinguish a measured zero from a withheld percentage.
