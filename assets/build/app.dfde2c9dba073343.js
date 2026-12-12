import {element, externalLink, paragraph} from './ui.1aadd3ce1eb65207.js';
import {groupCompetencies} from './competencies.e8578473cb374314.js';
import {createMap} from './map.a5268c711814f7cc.js';
import {mapView, readRoute, routeHash} from './routes.c95a6bd92a73b89b.js';
import {createSurvey, profiles} from './survey.ce36232d0473fbf7.js';
import {createResults} from './results.840cb42f0d22c4bc.js';
import {fetchAtlasResults, pollRefreshInterval, surveyApi, useShare} from './survey-data.36f00998e56aa8b4.js';
import {onPollSaved} from './poll.a2c0c90018f68530.js';
import {createFinder} from './finder.1e9491cda9c05146.js';

const $ = selector => document.querySelector(selector);
const theme = $('#theme');

function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  theme.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  theme.querySelector('span').textContent = dark ? 'Light' : 'Dark';
}

try { setTheme(localStorage.getItem('atlas-theme') === 'dark'); } catch { setTheme(false); }
theme.addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  setTheme(dark);
  try { localStorage.setItem('atlas-theme', dark ? 'dark' : 'light'); } catch {}
});

async function start() {
  const response = await fetch(new URL('./evidence.5868d0cd0b185f33.json', import.meta.url));
  if (!response.ok) throw new Error('Evidence unavailable');
  const {areas, frameworks, competencies} = await response.json();
  const groups = groupCompetencies(competencies, areas);
  const index = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, {area, skill}])));
  let route;

  function navigate(page, skillId, context = {}) {
    const target = routeHash(page, skillId, context);
    if (location.hash === target) render();
    else location.hash = target;
  }

  // The hero links to results once a skill, rather than just the ballot total, can be shown.
  let heroResults = false;
  let heroChecked = 0;
  let heroRequest;
  function onReport({data}) {
    heroChecked = Date.now();
    heroResults = [...index.keys()].some(id => useShare(data.skills[id]) !== null);
    $('#hero-poll').firstChild.textContent = heroResults ? 'Poll results ' : 'Add your experience ';
    $('#hero-poll').href = routeHash(heroResults ? 'results' : 'survey', '', route);
  }
  function updateHero() {
    if (heroRequest || Date.now() - heroChecked < pollRefreshInterval) return;
    const current = new AbortController();
    heroRequest = current;
    fetchAtlasResults(surveyApi, current.signal).then(report => {
      if (heroRequest === current) onReport(report);
    }).catch(() => {}).finally(() => {
      if (heroRequest === current) heroRequest = undefined;
    });
  }
  onPollSaved(() => {
    heroChecked = 0;
    if (route.page === 'map' && !route.skillId && mapView(route) !== 'matrix') updateHero();
  });
  const map = createMap({areas, index, groups, navigate, api: surveyApi, onReport});
  const finder = createFinder({areas, href: id => routeHash('map', id, {...route, view: mapView(route)})});
  $('#overview .map-views').before(finder.node);
  const survey = createSurvey({container: $('#survey-content'), areas, api: surveyApi});
  const results = createResults({container: $('#results-content'), areas, api: surveyApi, navigate, onReport});

  const mapping = $('#method-competencies');
  for (const item of frameworks) {
    const source = item.url === mapping.dataset.framework ? mapping : element('div', {class: 'source'});
    source.prepend(externalLink(item.title + ' · ' + item.year, item.url), paragraph(item.note, 'note'));
    $('#frameworks').append(source);
  }
  const records = [...index.values()].flatMap(({skill}) => skill.evidence);
  const publicationId = source => source.doi?.toLowerCase() || source.url;
  const distinct = new Set(records.map(publicationId));
  const developerStudies = new Set(records.filter(source => source.developerEvaluated).map(publicationId));
  const authorship = [['yes', 'Vendor only'], ['mixed', 'Mixed'], ['no', 'No vendor']];
  const body = $('#provenance-counts tbody');
  for (const [code, label] of [...authorship, ['', 'All placements']]) {
    const subset = code ? records.filter(source => source.vendorAuthored === code) : records;
    const own = subset.filter(source => source.developerEvaluated === true).length;
    body.append(element('tr', {}, element('th', {scope: 'row'}, label), element('td', {}, String(own)),
      element('td', {}, String(subset.length - own)), element('td', {}, String(subset.length))));
  }
  $('#provenance-scope').textContent = 'All ' + records.length + ' skill–source placements are coded. The table counts a publication each time it appears under a skill. Across the ' +
    distinct.size + ' distinct publications, ' + developerStudies.size + ' have at least one cited evaluation of the developers’ own work.';

  function activeSection() {
    return route.page === 'pilot' ? 'map' : route.page;
  }

  function routeTarget() {
    if (route.skillId && activeSection() === 'map') return $('#skill-title');
    if (route.skillId && route.page === 'survey' && document.getElementById('rate-' + route.skillId)) return document.getElementById('rate-' + route.skillId);
    if (route.page === 'methods' && route.section) {
      const section = $('#method-' + route.section);
      return section.querySelector('h3') || section;
    }
    return document.getElementById(activeSection()).querySelector('h2');
  }

  const returnNav = $('#return-nav');
  function sizeNavigation() {
    const height = $('.top').getBoundingClientRect().height;
    document.documentElement.style.setProperty('--top-height', height + 'px');
    document.documentElement.style.setProperty('--header-offset', (height + returnNav.offsetHeight + 12) + 'px');
  }
  const headerSize = new ResizeObserver(sizeNavigation);
  headerSize.observe($('.top'));
  headerSize.observe(returnNav);

  function overviewState(id) {
    const area = index.get(id)?.area;
    return area && !route.view && !route.stage && mapView(route) === 'workflow' ? {...route, stage: area.id} : route;
  }

  function showReturn() {
    returnNav.hidden = route.page === 'map' && !route.skillId;
    if (returnNav.hidden) return;
    const origin = route.page === 'methods' ? route.from : undefined;
    const page = origin?.page || 'map';
    const id = origin ? origin.skillId : route.page === 'map' ? '' : route.skillId;
    const title = index.get(id)?.skill.title;
    const context = page === 'map' && !id ? overviewState(route.skillId) : route;
    let label;
    if (page === 'map') {
      const area = areas.find(item => item.id === context.stage);
      label = title || (map.fromSearch(route.skillId, context) ? 'search results' : mapView(context) === 'matrix' ? 'comparison table' :
        mapView(context) === 'competencies' ? map.competencyTitle(context) : area?.title || 'skill workflow');
    } else if (page === 'pilot') label = title + ' pilot';
    else if (page === 'results') label = title ? 'poll results for ' + title : 'poll results for all skills';
    else label = title ? 'quick poll for ' + title : 'the quick poll';
    $('#return-label').textContent = 'Back to ' + label;
    $('#context-return').href = routeHash(page, id, context);
    // A numeric cell or a pilot can send a visitor straight to another view of a skill.
    const shortcut = route.page !== 'methods' && route.from;
    const extra = $('#origin-return');
    extra.hidden = !shortcut;
    if (shortcut) {
      extra.textContent = shortcut.page === 'pilot' ? 'Return to pilot plan' :
        mapView(route) === 'matrix' ? 'Return to comparison table' : mapView(route) === 'competencies' ? 'Return to competencies' : 'Return to workflow';
      extra.href = routeHash(shortcut.page, shortcut.skillId, route);
    }
  }

  function render() {
    const previous = route;
    route = readRoute(location.hash, index, areas, profiles, groups);
    const section = activeSection();
    const inOverview = section === 'map' && !route.skillId;
    for (const tab of document.querySelectorAll('.page-section')) tab.hidden = tab.id !== section;
    $('.hero').hidden = !inOverview;
    showReturn();
    sizeNavigation();
    const currentSkill = route.skillId || route.from?.skillId;
    for (const link of document.querySelectorAll('nav [data-nav]')) {
      const destination = link.dataset.nav;
      if (destination === section) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
      const preserveSkill = destination === 'survey' || destination === 'results';
      link.href = routeHash(destination, preserveSkill ? currentSkill : '', destination === 'map' ? overviewState(currentSkill) : route);
    }
    $('#hero-poll').href = routeHash(heroResults ? 'results' : 'survey', '', route);
    $('footer a').href = routeHash('methods', 'editorial', route);
    if (section !== 'results') results.hide();
    if (!inOverview) map.hideMatrix();
    if (inOverview && mapView(route) !== 'matrix') updateHero();
    else {
      heroRequest?.abort();
      heroRequest = undefined;
    }
    if (inOverview) {
      finder.update();
      map.showOverview(route);
    } else if (section === 'map') map.showSkill(route);
    else if (section === 'survey') survey.show(route.skillId, route);
    else if (section === 'results') results.show(route);

    const selected = index.get(route.skillId)?.skill.title;
    const sectionName = {map: 'Skill map', results: 'Poll results', survey: 'Quick poll', methods: 'Methods', pilot: 'Feasibility pilot'}[route.page];
    const dimension = inOverview && mapView(route) === 'competencies' ? map.competencyTitle(route) : '';
    document.title = [selected || dimension, sectionName, 'People Analytics AI Atlas'].filter(Boolean).join(' · ');

    // Keep an active filter or comparison control in view when the results route updates.
    const changedDimension = mapView(route) === 'competencies' &&
      (mapView(previous) !== 'competencies' || map.competencyTitle(previous) !== map.competencyTitle(route));
    if (inOverview && !changedDimension && map.restoreOverviewItem(previous?.skillId || previous?.from?.skillId)) return;
    if (route.page === 'results' && !route.skillId && previous?.page === 'results' && previous.skillId &&
        document.activeElement?.id !== 'result-skill' && results.focusOverviewRow(previous.skillId)) return;
    if (!location.hash) return;
    if (section === 'results' && previous?.page === 'results' &&
        (route.skillId === previous.skillId || document.activeElement?.id === 'result-skill')) return;
    if (inOverview && previous?.page === 'map' && !previous.skillId) {
      if (document.activeElement?.closest('.matrix-tools, .matrix-sort, #matrix-head, .map-views')) return;
      if (mapView(route) === 'workflow' && !route.stage && mapView(previous) === 'workflow' && previous.stage &&
        map.focusWorkAreaControl(previous.stage)) return;
    }
    if (inOverview && mapView(route) === 'workflow' && route.stage) {
      map.focusWorkArea();
      return;
    }
    if (inOverview && mapView(route) === 'competencies' && route.dimension) {
      map.focusCompetency();
      return;
    }
    if (section === 'survey' && previous?.page === 'survey' && document.activeElement?.id === 'survey-skill') return;
    const target = routeTarget();
    target.tabIndex = -1;
    target.focus({preventScroll: true});
    (target.closest('.section-head') || target).scrollIntoView({block: 'start'});
  }

  $('.skip').addEventListener('click', event => {
    event.preventDefault();
    const target = routeTarget();
    target.tabIndex = -1;
    target.focus({preventScroll: true});
    target.scrollIntoView({block: 'start'});
  });
  window.addEventListener('hashchange', render);
  render();
}

start().catch(error => {
  $('#overview').replaceChildren(paragraph('The interactive map could not load.', 'empty'),
    element('a', {href: 'skills/'}, 'Open the printable skill directory →'));
  console.error(error);
});
