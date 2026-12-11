import {pilotFields, sourceFields, SITE} from './pages.mjs';

export function evidenceTable(areas) {
  const skillColumns = ['id', 'title', 'grade', 'gradeRationale', 'stance', 'risk', 'verdict', 'lastReviewed', 'evidenceSummary'];
  const sourceColumns = ['title', 'author', 'year', 'url', 'kind', ...sourceFields.map(([key]) => key), 'provenanceUrl', 'finding', 'limit', 'dataUrl'];
  const rows = [['areaId', 'areaTitle', ...skillColumns.map(key => 'skill_' + key), 'skillUrl', ...sourceColumns.map(key => 'source_' + key)]];
  for (const area of areas) {
    for (const skill of area.skills) {
      for (const source of skill.evidence.length ? skill.evidence : [{}]) {
        rows.push([area.id, area.title, ...skillColumns.map(key => skill[key]), SITE + 'skills/' + skill.id + '/',
          ...sourceColumns.map(key => source[key])]);
      }
    }
  }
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

Adapt the plan before starting. Keep employee information out of this worksheet.

- Local owner:
- Reviewer:
- Start date:
- Model, version and access date:
- Approved data and tool:
- Prespecified adoption or stop rule:

${pilotFields.map(([key, label]) => `## ${label}\n\n${skill.pilot[key]}\n\nLocal adaptation:\n`).join('\n')}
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

Atlas plan reviewed ${skill.lastReviewed}. ${SITE}skills/${skill.id}/#pilot
`;
}
