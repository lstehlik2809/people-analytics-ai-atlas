# Write and review analysis code — output checklist

Reviewed 2026-12-11
https://lstehlik2809.github.io/people-analytics-ai-atlas/skills/write-analysis-code/

## Recommendation

Use generated R or Python for bounded transformations whose results you can test independently.

**Main risk** Accuracy

## Before releasing the output

- [ ] Use a small fixture with known results.
- [ ] Review statistical assumptions and reference groups.
- [ ] Run held-out tests independently of generated tests.
- [ ] Compare values in every derived field with expected values. Check variables as well as row counts.

## Sign-off

- Reviewer and date:
- Test case or approved reference:
- Exceptions and corrections:
- Release decision:
