import {currentEvaluations, freshnessLabels} from './source-metadata.6bc7ca8dc47c7198.js';

const pages = new Set(['map', 'pilot', 'results', 'survey', 'methods']);
const stances = ['Use with checks', 'Pilot first', 'Avoid for now'];
const matrixColumns = ['skill', 'grade', 'stance', 'risk', 'use', 'pilot'];
const mapViews = ['workflow', 'matrix', 'competencies'];
const methodSections = ['workflow', 'competencies', 'rubric', 'freshness', 'survey', 'editorial', 'history'];
const comparisons = [['teamSize', 'compareTeamSize'], ['companySize', 'compareCompanySize'], ['hq', 'compareHq']];

export function mapView(context = {}) {
  if (context.view) return context.view;
  if (context.dimension) return 'competencies';
  return !context.stage && (context.area || context.matrixSort || context.stance || context.freshness || context.pilots) ? 'matrix' : 'workflow';
}

export function routeHash(page, skillId, context = {}) {
  const {filters = {}, view, stage, area, matrixSort, stance, pilots} = context;
  const params = new URLSearchParams();
  if (mapViews.includes(view)) params.set('view', view);
  if (context.dimension) params.set('dimension', context.dimension);
  if (stage) params.set('stage', stage);
  if (area) params.set('area', area);
  if (matrixSort) params.set('sort', matrixSort);
  if (context.freshness) params.set('freshness', context.freshness);
  if (stance) params.set('stance', stance);
  if (pilots) params.set('pilots', '1');
  let origin;
  if (page === 'methods') origin = context.page === 'methods' ? context.from : context;
  else if (skillId && ['results', 'survey', 'pilot'].includes(page)) {
    if (context.page === 'map' && !context.skillId) origin = context;
    else if (context.page === 'pilot' && page !== 'pilot' && skillId === context.skillId) origin = context;
    else if (page === context.page && (context.from?.page === 'map' || context.from?.skillId === skillId)) origin = context.from;
  }
  if (origin && pages.has(origin.page) && origin.page !== 'methods') {
    params.set('from', origin.page + (origin.skillId ? '/' + origin.skillId : ''));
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

export function readRoute(hash, skills, areas, profiles, groups = new Map()) {
  const [path, query] = hash.slice(1).split('?');
  const [requested, id] = path.split('/');
  const params = new URLSearchParams(query);
  let page = pages.has(requested) ? requested : 'map';
  const skillId = page !== 'methods' && skills.has(id) ? id : '';
  if (page === 'pilot' && !skills.get(skillId)?.skill.pilot) page = 'map';
  const filters = {};
  const accepts = (name, value) => profiles[name][1].some(([key]) => key === value);
  for (const name of Object.keys(profiles)) {
    const value = params.get(name);
    if (value && accepts(name, value)) filters[name] = value;
  }
  const area = areas.some(item => item.id === params.get('area')) ? params.get('area') : '';
  const route = {page, skillId, area, filters, compareTeamSize: ''};
  const view = params.get('view');
  if (mapViews.includes(view)) route.view = view;
  if (groups.has(params.get('dimension'))) route.dimension = params.get('dimension');
  if (areas.some(item => item.id === params.get('stage'))) route.stage = params.get('stage');
  for (const [dimension, key] of comparisons) {
    const comparison = params.get(key);
    if (filters[dimension] && comparison !== filters[dimension] && accepts(dimension, comparison)) {
      route[key] = comparison;
      break;
    }
  }
  if (page === 'methods' && methodSections.includes(id)) route.section = id;
  if (page !== 'map') {
    const [sourcePage, sourceSkill = '', extra] = (params.get('from') || '').split('/');
    const supported = page === 'methods' || (skillId && ((sourcePage === 'map' && !sourceSkill) ||
      (sourcePage === 'pilot' && page !== 'pilot' && sourceSkill === skillId)));
    if (supported && pages.has(sourcePage) && sourcePage !== 'methods' && extra === undefined &&
        (!sourceSkill || skills.has(sourceSkill)) && (sourcePage !== 'pilot' || skills.get(sourceSkill)?.skill.pilot)) {
      route.from = {page: sourcePage, skillId: sourceSkill};
    }
  }
  const sort = params.get('sort');
  if (sort && matrixColumns.includes(sort.replace(/^-/, ''))) route.matrixSort = sort;
  const freshness = params.get('freshness');
  if (freshnessLabels.includes(freshness) || freshness === currentEvaluations) route.freshness = freshness;
  if (stances.includes(params.get('stance'))) route.stance = params.get('stance');
  if (params.get('pilots') === '1') route.pilots = true;
  return route;
}
