// The two ways of gathering evidence share a phase. Governance applies throughout.
export const workflowPhases = [
  ['Frame the question', ['consulting']],
  ['Gather evidence', ['data', 'listening']],
  ['Analyze', ['analysis']],
  ['Put findings to work', ['delivery']]
];
export const oversightArea = 'governance';

const gradeNames = new Map([
  ['A', 'Strong direct evidence'],
  ['B', 'Direct evaluation'],
  ['C', 'Indirect evaluation'],
  ['D', 'Preliminary'],
  ['No direct evidence', 'No assistance study']
]);
export const gradeOrder = [...gradeNames.keys()];

export function gradeName(grade) {
  return gradeNames.get(grade);
}

export function gradeLabel(grade) {
  return grade === 'No direct evidence' ? gradeName(grade) : grade + ' · ' + gradeName(grade);
}

export function gradeDistribution(skills) {
  const counts = new Map();
  for (const {grade} of skills) counts.set(grade, (counts.get(grade) || 0) + 1);
  return gradeOrder.filter(grade => counts.has(grade))
    .map(grade => ({grade, label: gradeName(grade), count: counts.get(grade)}));
}

export function nextWorkflowStep(areas, area, skill) {
  const position = area.skills.findIndex(item => item.id === skill.id);
  const next = area.skills[position + 1];
  if (position >= 0 && next) return {kind: 'skill', skill: next};
  const phase = workflowPhases.findIndex(([, ids]) => ids.includes(area.id));
  if (phase < 0 || phase + 1 === workflowPhases.length) return {kind: 'end'};
  const [title, ids] = workflowPhases[phase + 1];
  return {kind: 'stage', title, areas: ids.map(id => areas.find(item => item.id === id))};
}
