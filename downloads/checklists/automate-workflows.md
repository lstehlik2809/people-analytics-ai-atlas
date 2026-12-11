# Automate recurring analysis — output checklist

Reviewed 2026-12-11
https://lstehlik2809.github.io/people-analytics-ai-atlas/skills/automate-workflows/

## Recommendation

Replay late files, duplicates and interrupted runs before scheduling a generated workflow.

**Main risk** Accuracy

## Before releasing the output

- [ ] List required files, cutoff times, unique keys and rules for replacing a corrected period.
- [ ] Stage each update separately and check it against an independent rebuild.
- [ ] Replay the same batch twice and restart after an interrupted write.
- [ ] Check that missing inputs trigger an alert and leave the last approved report unchanged.
- [ ] Rehearse restoring the previous report before enabling the schedule.

## Sign-off

- Reviewer and date:
- Test case or approved reference:
- Exceptions and corrections:
- Release decision:
