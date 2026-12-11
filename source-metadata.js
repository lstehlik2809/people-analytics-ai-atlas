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

// These labels apply to the specific claim, at the edition's review date.
// A current risk study or usage estimate must never imply a current test of assistance.
export const freshnessLabels = ['Current', 'Historical', 'Enduring', 'Refresh needed'];
export const currentEvaluations = 'current-evaluations';

export function matchesFreshness(skill, filter) {
  return !filter || skill.evidence.some(source => filter === currentEvaluations
    ? source.role === 'Assistance evidence' && source.freshness === 'Current'
    : source.freshness === filter);
}

export function freshnessSummary(skill) {
  const evaluations = skill.evidence.filter(s => s.role === 'Assistance evidence');
  const other = skill.evidence.filter(s => s.role !== 'Assistance evidence');
  function breakdown(records) {
    return freshnessLabels.map(label => {
      const n = records.filter(s => s.freshness === label).length;
      return n ? n + ' ' + label.toLowerCase() : '';
    }).filter(Boolean).join(', ');
  }
  const counts = [];
  if (evaluations.length) counts.push('Assistance studies · ' + breakdown(evaluations));
  if (other.length) {
    const names = {'Risk evidence': 'Risk', 'Usage signal': 'Usage', Context: 'Context'};
    const roles = [...new Set(other.map(s => names[s.role]))];
    counts.push(roles.join(' / ') + ' · ' + breakdown(other));
  }
  return counts;
}

export function matrixFreshness(skill, filter) {
  if (freshnessLabels.includes(filter)) {
    const n = skill.evidence.filter(s => s.freshness === filter).length;
    return filter + ' · ' + n + (n === 1 ? ' source' : ' sources');
  }
  const evaluations = skill.evidence.filter(s => s.role === 'Assistance evidence');
  if (evaluations.length) {
    const n = evaluations.filter(s => s.freshness === 'Current').length;
    if (evaluations.length === 1) return evaluations[0].freshness + ' · 1 evaluation';
    return n + ' of ' + evaluations.length + ' evaluations current';
  }
  const current = skill.evidence.find(s => s.freshness === 'Current');
  return current ? 'Current ' + current.role.toLowerCase() : 'No assistance study';
}
