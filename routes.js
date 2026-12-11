const pages = new Set(['map', 'pilot', 'results', 'survey', 'methods']);

export function routeHash(page, skillId, {filters = {}, compareTeamSize = '', area = ''} = {}) {
  const params = new URLSearchParams();
  if (area && page === 'map' && !skillId) params.set('area', area);
  for (const name of ['teamSize', 'companySize', 'hq']) {
    if (filters[name]) params.set(name, filters[name]);
  }
  if (filters.teamSize && compareTeamSize && compareTeamSize !== filters.teamSize) {
    params.set('compareTeamSize', compareTeamSize);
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
  const comparison = params.get('compareTeamSize');
  const compareTeamSize = filters.teamSize && comparison !== filters.teamSize && accepts('teamSize', comparison)
    ? comparison : '';
  const area = areas.some(item => item.id === params.get('area')) ? params.get('area') : '';
  return {page, skillId, area, filters, compareTeamSize};
}
