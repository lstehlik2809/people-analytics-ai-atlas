import {element, externalLink, paragraph} from './ui.1aadd3ce1eb65207.js';
import {createMap} from './map.d6ebf32c97e07c22.js';
import {readRoute, routeHash} from './routes.9c23dc17ed65b980.js';
import {createSurvey, profiles, scale} from './survey.e0aff288f4758f12.js';
import {createResults} from './results.c019a036bc5c250b.js';
import {surveyApi} from './survey-data.5e8a3e51096c4978.js';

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
  const response = await fetch(new URL('./evidence.bff35ccae43c76f0.json', import.meta.url));
  if (!response.ok) throw new Error('Evidence unavailable');
  const {areas, frameworks} = await response.json();
  const index = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, {area, skill}])));
  let route;

  function navigate(page, skillId, context = {}) {
    const target = routeHash(page, skillId, context);
    if (location.hash === target) render();
    else location.hash = target;
  }

  const map = createMap({areas, index, navigate, api: surveyApi});
  const survey = createSurvey({
    form: $('#survey-form'), areas, api: surveyApi,
    onAccepted: skillId => navigate('results', skillId, route)
  });
  const results = createResults({
    container: $('#results-content'), areas, api: surveyApi, profiles, scale,
    getReceipt: survey.getReceipt, navigate
  });

  $('#frameworks').append(...frameworks.map(item => element('div', {class: 'source'},
    externalLink(item.title + ' · ' + item.year, item.url), paragraph(item.note, 'note'))));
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
    if (route.skillId && route.page === 'survey') return document.getElementById('rate-' + route.skillId);
    if (route.page === 'methods' && route.section) return $('#method-' + route.section + ' h3');
    return document.getElementById(activeSection()).querySelector('h2');
  }

  function render() {
    const previous = route;
    route = readRoute(location.hash, index, areas, profiles);
    const section = activeSection();
    const inOverview = section === 'map' && !route.skillId;
    for (const tab of document.querySelectorAll('.page-section')) tab.hidden = tab.id !== section;
    $('.hero').hidden = !inOverview;
    for (const link of document.querySelectorAll('nav [data-nav]')) {
      const destination = link.dataset.nav;
      if (destination === section) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
      const preserveSkill = destination === 'survey' || destination === 'results';
      link.href = routeHash(destination, preserveSkill ? route.skillId : '', route);
    }
    if (section !== 'results') results.hide();
    if (inOverview) map.showOverview(route);
    else if (section === 'map') map.showSkill(route);
    else if (section === 'survey') survey.show(route.skillId, route);
    else if (section === 'results') results.show(route);

    const selected = index.get(route.skillId)?.skill.title;
    const sectionName = {map: 'Skill map', results: 'Live results', survey: 'Your recent work', methods: 'Methods', pilot: 'Feasibility pilot'}[route.page];
    document.title = [selected, sectionName, 'People Analytics AI Atlas'].filter(Boolean).join(' · ');

    // Keep an active filter or comparison control in view when the results route updates.
    if (!location.hash) return;
    if (section === 'results' && previous?.page === 'results' &&
        (route.skillId === previous.skillId || document.activeElement?.id === 'result-skill')) return;
    if (inOverview && previous?.page === 'map' && !previous.skillId) {
      if (document.activeElement?.closest('.matrix-tools, #matrix-head')) return;
    }
    if (section === 'survey' && previous?.page === 'survey' && document.activeElement?.id === 'survey-skill') return;
    const target = routeTarget();
    target.tabIndex = -1;
    target.focus({preventScroll: true});
    target.scrollIntoView({block: 'start'});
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
