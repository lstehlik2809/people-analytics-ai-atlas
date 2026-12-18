# Audit for bias — feasibility and safety pilot

Can AI help draft matched cases that detect a known screening disparity?

This is a proposed local exercise. A small pilot can expose failures and inform a larger test. It cannot establish a productivity gain or justify a live personnel decision. Keep employee information out of this worksheet.

## Before the first run

- Owner and independent reviewer ____
- Date and model version ____
- Approved tool and permitted input data ____
- Unit of work and acceptance criteria ____
- Material failure that stops the test ____
- Rule for a larger test, agreed in advance ____

## Prepare the inputs

Build a synthetic screening exercise with a fixed cutoff. Include one rule that changes scores when an identity cue changes and a neutral control. Keep the affected cases and expected decisions with an independent auditor.

Local adaptation ____

## Set up the comparison

Give two analysts eight profile briefs near and away from the cutoff. Each creates matched pairs for all briefs. Randomize four AI-assisted briefs per analyst and use opposite methods per brief.

Local adaptation ____

## Review the work

Hide method labels. Verify that only the intended cue differs, then run valid pairs through both rules. Recalculate score differences and cutoff crossings from raw results.

Local adaptation ____

## Record outcomes and effort

Report invalid pairs, missed disparities, false alarms and total drafting and review time, including discarded pairs.

Local adaptation ____

## Apply the decision rule

Pause if a mismatched pair passes review. Extend synthetic testing only if assisted cases detect the planted disparity without false alarms and reduce rework or time. Reserve deployment decisions for a separate audit.

Local adaptation ____

## Task log

Follow the case count in your plan. This log has space for twelve pairs. Remove unused pairs or add rows as needed. Record each case under both methods, including rejections. Use anonymous codes. Include corrections in analyst and reviewer time. Keep reference answers out of the assistant’s inputs.

| Case | Analyst | Order | Method | Analyst min | Review min | Errors caught | Material error after review? | Units attempted | Units accepted |
| --- | --- | --- | --- | ---: | ---: | --- | --- | ---: | ---: |
| 1 | | | Usual | | | | | | |
| 1 | | | Assisted | | | | | | |
| 2 | | | Usual | | | | | | |
| 2 | | | Assisted | | | | | | |
| 3 | | | Usual | | | | | | |
| 3 | | | Assisted | | | | | | |
| 4 | | | Usual | | | | | | |
| 4 | | | Assisted | | | | | | |
| 5 | | | Usual | | | | | | |
| 5 | | | Assisted | | | | | | |
| 6 | | | Usual | | | | | | |
| 6 | | | Assisted | | | | | | |
| 7 | | | Usual | | | | | | |
| 7 | | | Assisted | | | | | | |
| 8 | | | Usual | | | | | | |
| 8 | | | Assisted | | | | | | |
| 9 | | | Usual | | | | | | |
| 9 | | | Assisted | | | | | | |
| 10 | | | Usual | | | | | | |
| 10 | | | Assisted | | | | | | |
| 11 | | | Usual | | | | | | |
| 11 | | | Assisted | | | | | | |
| 12 | | | Usual | | | | | | |
| 12 | | | Assisted | | | | | | |

## Compare the two methods

Apply the stop rule first. Require at least the usual number of accepted cases and check missed errors before comparing speed. Report the task-specific measures above alongside the totals.

| Measure | Usual | Assisted |
| --- | ---: | ---: |
| Units attempted | | |
| Units accepted | | |
| Material errors after review | | |
| Total analyst and reviewer minutes across all attempts | | |
| Total minutes divided by accepted units | | |

Include time spent on rejected work and manual fallback in the numerator. If no units were accepted, leave the time per accepted unit undefined. If the plan calls for a median, record it separately with the number of cases included.

- Recurring corrections and unresolved risks ____
- Decision against the agreed rule and supporting observations ____
- Next step, owner and review date ____

Atlas plan reviewed 2026-12-11. https://lstehlik2809.github.io/people-analytics-ai-atlas/skills/audit-fairness/#pilot
