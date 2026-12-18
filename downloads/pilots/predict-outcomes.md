# Build and validate predictive models — feasibility and safety pilot

Can an assistant reduce the work needed to build a site-level risk model that passes an independent time-based test?

This is a proposed local exercise. A small pilot can expose failures and inform a larger test. It cannot establish a productivity gain or justify a live personnel decision. Keep employee information out of this worksheet.

## Before the first run

- Owner and independent reviewer ____
- Date and model version ____
- Approved tool and permitted input data ____
- Unit of work and acceptance criteria ____
- Material failure that stops the test ____
- Rule for a larger test, agreed in advance ____

## Prepare the inputs

Prepare six synthetic panels with 100 sites over 12 quarters. Predict whether voluntary exits exceed 5% of opening headcount next quarter. Include delayed data and a backfilled exit field. Reserve the last four outcome quarters and independent reference results for scoring.

Local adaptation ____

## Set up the comparison

Two analysts implement the same logistic model, fixed predictors and training event-rate baseline. Randomize AI assistance to three panels per analyst with opposite methods on each. Set probability bands and numerical tolerances in advance.

Local adaptation ____

## Review the work

A reviewer blind to method audits timestamps, training labels and preprocessing. The reviewer runs each frozen script on the reserved quarters and checks its predictions, both Brier scores and observed rates by probability band against the reference.

Local adaptation ____

## Record outcomes and effort

Compare valid runs, missed leakage, score discrepancies and total minutes including review, fixes and discarded runs. Record whether the model beat the event-rate baseline separately from time saved.

Local adaptation ____

## Apply the decision rule

Stop on leakage or individual scoring. Try new panels only if all six assisted scripts reproduce the reference within tolerance and take less total time. Keep the model out of personnel decisions.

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

Atlas plan reviewed 2026-12-11. https://lstehlik2809.github.io/people-analytics-ai-atlas/skills/predict-outcomes/#pilot
