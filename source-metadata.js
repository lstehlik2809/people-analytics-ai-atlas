export const provenanceFlags = [
  ['vendorAuthored', 'Vendor-authored'],
  ['developerEvaluated', 'Developer-evaluated']
];

const vendorLabels = {yes: 'Yes', no: 'No', mixed: 'Mixed'};

export function sourceDisplayValue(source, key) {
  if (key === 'vendorAuthored') return vendorLabels[source.vendorAuthored];
  if (key === 'developerEvaluated' && typeof source.developerEvaluated === 'boolean') {
    return source.developerEvaluated ? 'Yes' : 'No';
  }
  return source[key];
}

// Grade applies to the skill as a whole. A source may describe risk or exposure without testing assistance.
export function evidenceCoverage(skill) {
  const count = skill.evidence.filter(source => source.role === 'Assistance evidence').length;
  const total = skill.evidence.length;
  const label = total + (total === 1 ? ' source' : ' sources');
  const studies = count === 1 ? '1 evaluation of AI assistance' : count + ' evaluations of AI assistance';
  const context = [...new Set(skill.evidence.map(source => source.role))].join(' · ');
  const scope = !count ? context + ' only' :
    studies + (skill.grade === 'C' ? ' · Indirect for this skill' : '');
  return {label, scope};
}
