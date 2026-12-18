# Evaluate hiring models — feasibility and safety pilot

Can an assistant help analysts catch invalid comparisons between hiring rules?

This is a proposed local exercise. A small pilot can expose failures and inform a larger test. It cannot establish a productivity gain or justify a live personnel decision. Keep employee information out of this worksheet.

## Before the first run

- Owner and independent reviewer ____
- Date and model version ____
- Approved tool and permitted input data ____
- Unit of work and acceptance criteria ____
- Material failure that stops the test ____
- Rule for a larger test, agreed in advance ____

## Prepare the inputs

Create six synthetic hiring rounds with two fixed screening rules, tied scores and job performance observed only for some hires. Set a common shortlist size and reserve independently calculated results for review.

Local adaptation ____

## Set up the comparison

Two analysts write evaluation tests for each round. Randomly allocate AI assistance to three rounds each, assigning opposite methods per round. Use identical tie rules and reporting requirements.

Local adaptation ____

## Review the work

Have a reviewer blind to method reproduce shortlist overlap, subgroup counts and outcome coverage. Check whether each report explains why observed outcomes alone cannot establish which rule would hire better performers.

Local adaptation ____

## Record outcomes and effort

Record incorrect counts, missed selection problems and total minutes for coding, review, fixes and discarded runs.

Local adaptation ____

## Apply the decision rule

Stop if any reviewed test treats unobserved performance as failure. Expand synthetic testing only if all counts reconcile, missing outcomes remain explicit and assisted tests catch more errors or take less time.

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

Atlas plan reviewed 2026-12-11. https://lstehlik2809.github.io/people-analytics-ai-atlas/skills/evaluate-selection/#pilot
