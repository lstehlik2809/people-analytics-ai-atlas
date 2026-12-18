import {competencyRoute} from '../../competencies.js';
import {pilotFields, sourceFields, SITE} from './pages.mjs';

export function evidenceTable(areas) {
  const skillColumns = ['id', 'title', 'grade', 'gradeRationale', 'stance', 'risk', 'verdict', 'lastReviewed', 'evidenceSummary'];
  const sourceColumns = ['title', 'author', 'year', 'url', 'kind', ...sourceFields.map(([key]) => key), 'provenanceUrl', 'finding', 'limit', 'dataUrl', 'freshness', 'freshnessNote', 'updateUrl'];
  const rows = [['areaId', 'areaTitle', ...skillColumns.map(key => 'task_' + key), 'taskUrl', ...sourceColumns.map(key => 'source_' + key)]];
  for (const area of areas) {
    for (const skill of area.skills) {
      for (const source of skill.evidence.length ? skill.evidence : [{}]) {
        rows.push([area.id, area.title, ...skillColumns.map(key => skill[key]), SITE + 'skills/' + skill.id + '/',
          ...sourceColumns.map(key => source[key])]);
      }
    }
  }
  return csv(rows);
}

// Keep related dimensions separate from publications so aggregations cannot multiply the evidence.
export function competencyTable(groups) {
  const rows = [['dimensionId', 'aihrDomain', 'aihrDimension', 'mapping', 'taskId', 'taskTitle',
    'workArea', 'reason', 'dimensionUrl', 'taskUrl']];
  for (const group of groups.values()) {
    const url = SITE + competencyRoute({}, group.id);
    const prefix = [group.id, group.domain, group.title];
    if (!group.tasks.length) rows.push([...prefix, 'Outside scope', '', '', '', group.description, url, '']);
    for (const {area, skill, primary, reason} of group.tasks) {
      rows.push([...prefix, primary ? 'Primary' : 'Related', skill.id, skill.title, area.title,
        reason, url, SITE + 'skills/' + skill.id + '/']);
    }
  }
  return csv(rows);
}

function csv(rows) {
  // Quote every field, including embedded commas and line breaks (RFC 4180).
  return rows.map(row => row.map(value => '"' + String(value ?? '').replaceAll('"', '""') + '"').join(',')).join('\r\n') + '\r\n';
}

export function checklist(skill) {
  return `# ${skill.title} — output checklist

Reviewed ${skill.lastReviewed}
${SITE}skills/${skill.id}/

## Recommendation

${skill.verdict}

**Main risk** ${skill.risk}

## Before releasing the output

${skill.checklist.map(item => '- [ ] ' + item).join('\n')}

## Sign-off

- Reviewer and date:
- Test case or approved reference:
- Exceptions and corrections:
- Release decision:
`;
}

export function pilotTemplate(skill) {
  return `# ${skill.title} — feasibility and safety pilot

${skill.pilot.question}

This is a proposed local exercise. A small pilot can expose failures and inform a larger test. It cannot establish a productivity gain or justify a live personnel decision. Keep employee information out of this worksheet.

## Before the first run

- Owner and independent reviewer ____
- Date and model version ____
- Approved tool and permitted input data ____
- Unit of work and acceptance criteria ____
- Material failure that stops the test ____
- Rule for a larger test, agreed in advance ____

${pilotFields.map(([key, label]) => `## ${label}\n\n${skill.pilot[key]}\n\nLocal adaptation ____\n`).join('\n')}
## Task log

Follow the case count in your plan. This log has space for twelve pairs. Remove unused pairs or add rows as needed. Record each case under both methods, including rejections. Use anonymous codes. Include corrections in analyst and reviewer time. Keep reference answers out of the assistant’s inputs.

| Case | Analyst | Order | Method | Analyst min | Review min | Errors caught | Material error after review? | Units attempted | Units accepted |
| --- | --- | --- | --- | ---: | ---: | --- | --- | ---: | ---: |
${Array.from({length: 12}, (_, i) => [`| ${i + 1} | | | Usual | | | | | | |`, `| ${i + 1} | | | Assisted | | | | | | |`].join('\n')).join('\n')}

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

Atlas plan reviewed ${skill.lastReviewed}. ${SITE}skills/${skill.id}/#pilot
`;
}
