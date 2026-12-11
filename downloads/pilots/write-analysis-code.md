# Write and review analysis code — feasibility and safety pilot

Can assisted R or Python pass independent tests with less analyst and reviewer time?

Adapt the plan before starting. Keep employee information out of this worksheet.

- Local owner:
- Reviewer:
- Start date:
- Model, version and access date:
- Approved data and tool:
- Prespecified adoption or stop rule:

## Prepare the inputs

Choose ten short transformations with synthetic fixtures and held-out oracle results covering missing groups, duplicate IDs and reference dates. Keep the tests hidden from both drafting methods.

Local adaptation:

## Set up the comparison

Two analysts each solve ten cases once. Give each five assisted and five usual-workflow cases in random order; assign opposite methods across analysts per case. Record language, libraries, tool, model version and date.

Local adaptation:

## Review the work

Run held-out tests in the same environment for both methods. Inspect missing-data assumptions, joins and statistical defaults. Reviewers receive code without an explicit method label.

Local adaptation:

## Measure accepted work

Report first-pass and final test outcomes, failed cases, material errors and median total minutes per accepted solution including prompts, debugging and review.

Local adaptation:

## Apply the decision rule

Illustrative rule for a larger trial: all accepted solutions pass the independent tests, zero material errors survive review and median total time is at least 15% lower. Stop any run that reads or writes outside the approved inputs and outputs.

Local adaptation:

## Task log

Use one row per task and method. Record corrections and reviewer time through acceptance.

| Task ID | Analyst code | Order | Method | Model / version | Analyst minutes | Reviewer minutes | Errors caught | Material error after review? | Accepted? |
| --- | --- | --- | --- | --- | ---: | ---: | --- | --- | --- |
| | | | | | | | | | |
| | | | | | | | | | |

## Review and decision

- Tasks attempted and accepted by method:
- Median minutes per accepted output by method:
- Material errors and recurrent corrections:
- Decision against the prespecified rule:
- Follow-up owner and date:

Atlas plan reviewed 2026-12-11. https://lstehlik2809.github.io/people-analytics-ai-atlas/skills/write-analysis-code/#pilot
