# Write and review analysis code — feasibility and safety pilot

Can assisted R or Python pass independent tests with less analyst and reviewer time?

This is a proposed local exercise. A small pilot can expose failures and inform a larger test. It cannot establish a productivity gain or justify a live personnel decision. Keep employee information out of this worksheet.

## Before the first run

- Owner and independent reviewer ____
- Date and model version ____
- Approved tool and permitted input data ____
- Unit of work and acceptance criteria ____
- Material failure that stops the test ____
- Rule for a larger test, agreed in advance ____

## Prepare the inputs

Choose ten short transformations with synthetic fixtures and held-out oracle results covering missing groups, duplicate IDs and reference dates. Keep the tests hidden from both drafting methods.

Local adaptation ____

## Set up the comparison

Two analysts each solve ten cases once. Give each five assisted and five usual-workflow cases in random order; assign opposite methods across analysts per case. Record language, libraries, tool, model version and date.

Local adaptation ____

## Review the work

Run held-out tests in the same environment for both methods. Inspect missing-data assumptions, joins and statistical defaults. Reviewers receive code without an explicit method label.

Local adaptation ____

## Record outcomes and effort

Report first-pass and final test outcomes, failed cases, material errors and median total minutes per accepted solution including prompts, debugging and review.

Local adaptation ____

## Apply the decision rule

Illustrative rule for a larger trial: all accepted solutions pass the independent tests, zero material errors survive review and median total time is at least 15% lower. Stop any run that reads or writes outside the approved inputs and outputs.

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

Apply the stop rule first. Check coverage, missed errors and rejected work before comparing speed. Report the task-specific measures above alongside the totals.

| Measure | Usual | Assisted |
| --- | ---: | ---: |
| Units attempted | | |
| Units accepted | | |
| Material errors after review | | |
| Total analyst and reviewer minutes across all attempts | | |
| Total minutes divided by accepted units | | |

Include time spent on rejected work in the numerator. If no units were accepted, leave the time per accepted unit undefined. If the plan calls for a median, record it separately with the number of cases included.

- Recurring corrections and unresolved risks ____
- Decision against the agreed rule and supporting observations ____
- Next step, owner and review date ____

Atlas plan reviewed 2026-12-11. https://lstehlik2809.github.io/people-analytics-ai-atlas/skills/write-analysis-code/#pilot
