# Deploy and monitor AI workflows — feasibility and safety pilot

Can an assistant help reviewers catch a faulty update before it reaches users?

This is a proposed local exercise. A small pilot can expose failures and inform a larger test. It cannot establish a productivity gain or justify a live personnel decision. Keep employee information out of this worksheet.

## Before the first run

- Owner and independent reviewer ____
- Date and model version ____
- Approved tool and permitted input data ____
- Unit of work and acceptance criteria ____
- Material failure that stops the test ____
- Rule for a larger test, agreed in advance ____

## Prepare the inputs

Create six simulated updates to a read-only headcount assistant. Two preserve correct behavior. Four introduce one fault each, covering a stale month, people counted twice for holding two jobs, a missing team and a restricted figure shown to the wrong role. Keep the fault list and expected decisions private.

Local adaptation ____

## Set up the comparison

Two analysts each design checks and decide whether to release all six updates in random order. Assign three updates per analyst with AI help and three without it, using opposite methods per update. Give both the same approved definitions, access rules, test accounts and time budget.

Local adaptation ____

## Review the work

Run fixed questions and fresh synthetic requests three times per version. Have analysts restore the prior version after each blocked update. A reviewer blind to method checks the release decisions against the hidden cases and verifies recovery.

Local adaptation ____

## Record outcomes and effort

Compare missed faults, clean releases blocked, time to detect each fault and successful rollbacks. Include test writing, false alarms, corrections, rejected suggestions and review in total staff time.

Local adaptation ____

## Apply the decision rule

Stop if either analyst clears a restricted disclosure or cannot restore safe service. Extend the simulation only if assisted review blocks all four faulty updates, clears both clean updates and reduces errors or total time.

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

Atlas plan reviewed 2026-12-11. https://lstehlik2809.github.io/people-analytics-ai-atlas/skills/monitor-systems/#pilot
