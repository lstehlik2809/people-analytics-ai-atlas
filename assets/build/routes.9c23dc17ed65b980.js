const pages = new Set(['map', 'pilot', 'results', 'survey', 'methods']);
const stances = ['Use with checks', 'Pilot first', 'Avoid for now'];
const matrixColumns = ['skill', 'grade', 'stance', 'risk', 'use', 'pilot'];
const methodSections = ['rubric', 'survey', 'editorial', 'history'];
const comparisons = [['teamSize', 'compareTeamSize'], ['companySize', 'compareCompanySize'], ['hq', 'compareHq']];

export function routeHash(page, skillId, context = {}) {
  const {filters = {}, area = '', matrixSort, stance, pilots} = context;
  const params = new URLSearchParams();
  if (page === 'map' || page === 'pilot') {
    if (area) params.set('area', area);
    if (matrixSort && matrixSort !== 'grade') params.set('sort', matrixSort);
    if (stance) params.set('stance', stance);
    if (pilots) params.set('pilots', '1');
  }
  for (const name of ['teamSize', 'companySize', 'hq']) {
    if (filters[name]) params.set(name, filters[name]);
  }
  for (const [dimension, key] of comparisons) {
    if (filters[dimension] && context[key] && context[key] !== filters[dimension]) {
      params.set(key, context[key]);
      break;
    }
  }
  const query = params.toString();
  return '#' + page + (skillId ? '/' + encodeURIComponent(skillId) : '') + (query ? '?' + query : '');
}

export function readRoute(hash, skills, areas, profiles) {
  const [path, query] = hash.slice(1).split('?');
  const [requested, id] = path.split('/');
  const params = new URLSearchParams(query);
  let page = pages.has(requested) ? requested : 'map';
  const skillId = skills.has(id) ? id : '';
  if (page === 'pilot' && !skills.get(skillId)?.skill.pilot) page = 'map';
  const filters = {};
  const accepts = (name, value) => profiles[name][1].some(([key]) => key === value);
  for (const name of Object.keys(profiles)) {
    const value = params.get(name);
    if (value && accepts(name, value)) filters[name] = value;
  }
  const area = areas.some(item => item.id === params.get('area')) ? params.get('area') : '';
  const route = {page, skillId, area, filters, compareTeamSize: ''};
  for (const [dimension, key] of comparisons) {
    const comparison = params.get(key);
    if (filters[dimension] && comparison !== filters[dimension] && accepts(dimension, comparison)) {
      route[key] = comparison;
      break;
    }
  }
  if (page === 'methods' && methodSections.includes(id)) route.section = id;
  const sort = params.get('sort');
  if (sort && matrixColumns.includes(sort.replace(/^-/, ''))) route.matrixSort = sort;
  if (stances.includes(params.get('stance'))) route.stance = params.get('stance');
  if (params.get('pilots') === '1') route.pilots = true;
  return route;
}
