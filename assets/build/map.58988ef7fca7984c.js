import {element, paragraph, externalLink} from './ui.1aadd3ce1eb65207.js';
import {mapView, routeHash} from './routes.eb0fe19ee1a9de32.js';
import {createCompetencies, competencyRoute} from './competencies.281334326f2bcca3.js';
import {createWorkflow} from './workflow.e41f82fedf5ca858.js';
import {gradeLabel, gradeOrder, nextWorkflowStep} from './workflow-model.70dea1f477754eef.js';
import {fetchAtlasResults, isOlderSnapshot, pollAccepting, pollRefreshInterval, pendingCount, unfilteredThreshold, useShare} from './survey-data.1c0a989f03e6ef78.js';
import {onPollSaved, pollCard, setPollApi} from './poll.3887d55741681ed2.js';
import {currentEvaluations, evidenceCoverage, freshnessLabels, freshnessSummary, matrixFreshness,
  matchesFreshness, provenanceFlags, sourceDisplayValue} from './source-metadata.829e4304370473b0.js';

const stanceOrder = ['Use with checks', 'Pilot first', 'Avoid for now'];
const columns = [['skill', 'Task'], ['grade', 'Evidence grade'], ['stance', 'Recommendation'], ['risk', 'Main risk'], ['use', 'Used AI last time'], ['pilot', 'Pilot']];
export {useShare};
const percentage = new Intl.NumberFormat('en', {style: 'percent', maximumFractionDigits: 0});

function skillPage(id) { return 'skills/' + encodeURIComponent(id) + '/'; }
function downloadLink(href, title) { return element('a', {href, download: ''}, title); }

function sourceCard(source) {
  const meta = paragraph([source.directness, source.design, source.publicationStatus].filter(Boolean).join(' · '), 'source-meta');
  for (const [key, label] of provenanceFlags) {
    const value = sourceDisplayValue(source, key);
    meta.append(' · ', element('span', {class: 'source-flag'}, label + ' ',
      element(value === 'Yes' ? 'strong' : 'span', {}, value)));
  }
  const block = element('section', {class: 'source evidence-record'},
    meta,
    externalLink(source.title, source.url),
    paragraph(source.author + ' · ' + source.year, 'byline'));
  if (source.evaluationDate) block.append(paragraph(source.model + ' · ' + source.evaluationDate, 'note'));
  if (source.observedPeriod) block.append(paragraph('Observations · ' + source.observedPeriod, 'note'));
  const freshness = element('p', {class: 'source-freshness', 'data-freshness': source.freshness},
    element('strong', {}, source.freshness), ' · ', source.freshnessNote);
  if (source.updateUrl) freshness.append(' ', externalLink('Check the timeline', source.updateUrl));
  block.append(freshness, paragraph(source.finding), paragraph(source.limit, 'note'));
  const provenance = element('details', {class: 'source-provenance'}, element('summary', {}, 'Source details and data'));
  const fields = [['Role', source.role], ['Source provenance', source.provenance],
    ['Primary documentation', externalLink('Verify authorship and evaluation', source.provenanceUrl)],
    ['Model or system', source.evaluationDate ? null : source.model],
    ['DOI', source.doi]];
  const list = element('dl', {class: 'source-facts'});
  for (const [label, value] of fields) if (value) list.append(element('div', {}, element('dt', {}, label), element('dd', {}, value)));
  provenance.append(list);
  if (source.dataUrl) provenance.append(externalLink('Task-level data', source.dataUrl));
  block.append(provenance);
  return block;
}

function pilotPlan(skill) {
  const steps = element('dl', {class: 'pilot-steps'});
  for (const [field, label] of [['input', 'Prepare'], ['baseline', 'Run the comparison'], ['check', 'Verify'], ['outcome', 'Record'], ['stop', 'Decision rule']]) {
    steps.append(element('div', {}, element('dt', {}, label), element('dd', {}, skill.pilot[field])));
  }
  return element('section', {class: 'pilot-plan'}, paragraph('Editorial feasibility and safety pilot', 'eyebrow'),
    element('h4', {}, skill.pilot.question), paragraph('Agree on a rule before starting. The thresholds below are examples for a small trial. Passing one supports further testing only.', 'note'), steps, downloadLink('downloads/pilots/' + skill.id + '.md', 'Download editable pilot worksheet ↓'));
}

function shareFooter(url, printable, label) {
  const button = element('button', {type: 'button', class: 'share-link'}, 'Copy link');
  const message = element('span', {class: 'share-status', role: 'status'});
  const box = element('div', {class: 'share-control no-print', role: 'group', 'aria-labelledby': 'skill-share-label'},
    element('span', {id: 'skill-share-label'}, label),
    button, element('a', {class: 'text-control', href: printable}, 'Printable profile'), message);
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      message.textContent = 'Link copied';
    } catch {
      const field = element('input', {readonly: '', 'aria-label': 'Shareable link', value: url});
      message.replaceChildren(field);
      field.focus();
      field.select();
    }
  });
  return box;
}

export function createMap({areas, index, groups, navigate, api, onReport}) {
  setPollApi(api);
  const byId = id => document.getElementById(id);
  const menu = byId('areas');
  const explorer = byId('map-explorer');
  const overview = byId('overview');
  const rows = byId('matrix-rows');
  const headerRow = byId('matrix-head');
  const matrixView = byId('matrix-view');
  const selectArea = byId('overview-area');
  const selectStance = byId('overview-stance');
  const onlyPilots = byId('overview-pilots');
  const selectFreshness = byId('overview-freshness');
  selectFreshness.append(element('option', {value: currentEvaluations}, 'Current evaluations'),
    ...freshnessLabels.map(label => element('option', {value: label}, label)));
  const detail = byId('detail');
  const workflow = createWorkflow(byId('workflow-view'), areas);
  const competencyView = byId('competencies-view');
  const competencies = createCompetencies(competencyView, groups);
  const entries = [...index.values()];
  let context = {};
  let lastPick;
  let report;
  let hasSurveyColumn = false;
  let lastCheck = 0;
  let lastSuccessfulRead = 0;
  let matrixOpen = false;
  let request;
  let timer;
  let unavailable = false;
  byId('map-scope').textContent = areas.length + ' work areas · ' + entries.length + ' tasks';

  function skillLink(skill, className) {
    return element('a', {class: className, 'data-skill': skill.id, href: routeHash('map', skill.id, context)}, skill.title);
  }

  overview.addEventListener('click', event => {
    const link = event.target.closest('a');
    const id = link?.dataset.skill || link?.closest('tr')?.dataset.id;
    if (!id || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const kind = link.hasAttribute('data-search-hit') ? 'search' : link.hasAttribute('data-finding') ? 'finding' :
      link.dataset.signal ? 'signal' : link.hash.startsWith('#pilot/') ? 'pilot' : 'skill';
    lastPick = {id, kind, link, view: mapView(context), top: link.getBoundingClientRect().top};
  });

  function expand(group, open) {
    group.querySelector('.area-button').setAttribute('aria-expanded', String(open));
    group.querySelector('.skill-list').hidden = !open;
  }
  for (const area of areas) {
    selectArea.append(element('option', {value: area.id}, area.title));
    const panelId = 'skills-' + area.id;
    const button = element('button', {class: 'area-button', type: 'button', 'aria-controls': panelId, 'aria-expanded': 'false'},
      area.title, element('span', {'aria-hidden': 'true'}, '⌄'));
    const list = element('div', {class: 'skill-list', id: panelId, hidden: ''}, ...area.skills.map(s => skillLink(s, 'skill-button')));
    const group = element('section', {class: 'area-group', 'data-area': area.id}, button, list);
    button.addEventListener('click', () => expand(group, list.hidden));
    menu.append(group);
  }

  // The compact layout uses the same URL state and comparator as the column headings.
  const compactSort = byId('matrix-sort');
  const sortLabels = {
    skill: ['Task A–Z', 'Task Z–A'], grade: ['Strongest evidence', 'Weakest evidence'],
    stance: ['Use with checks first', 'Avoid for now first'], risk: ['Risk A–Z', 'Risk Z–A'],
    use: ['Lowest AI use', 'Highest AI use'], pilot: ['No pilot first', 'Pilot plans first']
  };
  for (const [key] of columns) {
    sortLabels[key].forEach((label, index) => compactSort.append(element('option', {value: (index ? '-' : '') + key}, label)));
  }
  compactSort.addEventListener('change', () => navigate('map', '', {...context, matrixSort: compactSort.value}));
  const headers = new Map();
  function effectiveSort() {
    const requested = context.matrixSort || 'grade';
    return !hasSurveyColumn && requested.replace(/^-/, '') === 'use' ? 'grade' : requested;
  }
  for (const [key, title] of columns) {
    const indicator = element('span', {'aria-hidden': 'true', class: 'sort-indicator'});
    const button = element('button', {type: 'button', title: 'Sort by ' + title.toLowerCase()}, title, indicator);
    button.addEventListener('click', () => {
      const current = effectiveSort();
      const next = current === key ? '-' + key : current === '-' + key ? key : key === 'use' || key === 'pilot' ? '-' + key : key;
      navigate('map', '', {...context, matrixSort: next});
    });
    const head = element('th', {scope: 'col'}, button);
    headers.set(key, {head, indicator});
    if (key !== 'use') headerRow.append(head);
  }

  function changeFilters() {
    navigate('map', '', {...context, area: selectArea.value, stance: selectStance.value, freshness: selectFreshness.value, pilots: onlyPilots.checked});
  }
  for (const control of [selectArea, selectStance, selectFreshness, onlyPilots]) control.addEventListener('change', changeFilters);

  function columnValue(skill, column) {
    if (column === 'grade') return gradeOrder.indexOf(skill.grade);
    if (column === 'stance') return stanceOrder.indexOf(skill.stance);
    if (column === 'use') return useShare(report?.data.skills[skill.id]);
    if (column === 'pilot') return Number(Boolean(skill.pilot));
    return column === 'skill' ? skill.title : skill.risk;
  }

  function updateSignal(link) {
    const cell = report?.data.skills[link.dataset.signal];
    const share = useShare(cell);
    if (share !== null) link.textContent = percentage.format(share) + ' · n=' + cell.n;
    else if (cell?.state === 'empty' && cell.n === 0) link.textContent = '0 Yes or No answers';
    else if (pendingCount(cell)) link.textContent = cell.n + (cell.n === 1 ? ' answer' : ' answers');
    else if (cell?.state === 'suppressed' || (cell?.state === 'available' && Number.isSafeInteger(cell.n) && cell.n > 0 && cell.n < unfilteredThreshold)) link.textContent = 'Below ' + unfilteredThreshold;
    else link.textContent = 'Unavailable';
  }

  function renderRows() {
    const useHead = headers.get('use').head;
    if (hasSurveyColumn && !useHead.parentElement) headerRow.insertBefore(useHead, headers.get('pilot').head);
    else if (!hasSurveyColumn && useHead.parentElement) useHead.remove();
    rows.closest('table').classList.toggle('has-survey-column', hasSurveyColumn);
    const sort = effectiveSort();
    for (const option of compactSort.options) {
      if (option.value.replace(/^-/, '') === 'use') option.hidden = option.disabled = !hasSurveyColumn;
    }
    compactSort.value = sort;
    const column = sort.replace(/^-/, '');
    const direction = sort.startsWith('-') ? -1 : 1;
    for (const [key, {head, indicator}] of headers) {
      if (key === column) head.setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending');
      else head.removeAttribute('aria-sort');
      indicator.textContent = key === column ? (direction === 1 ? '↑' : '↓') : '';
    }
    const selected = entries.filter(({area, skill}) => (!context.area || area.id === context.area) &&
      (!context.stance || skill.stance === context.stance) && (!context.pilots || skill.pilot) &&
      matchesFreshness(skill, context.freshness));
    selected.sort(({skill: a}, {skill: b}) => {
      const left = columnValue(a, column);
      const right = columnValue(b, column);
      if (left === null && right !== null) return 1;
      if (right === null && left !== null) return -1;
      const comparison = typeof left === 'string' ? left.localeCompare(right) : left - right;
      return direction * comparison || a.title.localeCompare(b.title);
    });
    const scope = byId('matrix-scope');
    const label = selected.length + ' of ' + entries.length + ' tasks';
    if (scope.textContent !== label) scope.textContent = label;
    rows.replaceChildren();
    for (const {area, skill} of selected) {
      const surveyCells = [];
      if (hasSurveyColumn) {
        // A matrix share links to the same unfiltered survey population.
        const signal = element('a', {'data-signal': skill.id, href: routeHash('results', skill.id, {...context, filters: {}})});
        updateSignal(signal);
        surveyCells.push(element('td', {class: 'matrix-use'}, element('span', {class: 'matrix-field'}, 'Used AI last time '), signal));
      }
      const pilot = skill.pilot ? element('a', {href: routeHash('pilot', skill.id, context)}, 'Pilot plan →') :
        element('span', {class: 'matrix-dash', 'aria-label': 'No worked pilot'}, '—');
      rows.append(element('tr', {'data-id': skill.id},
        element('th', {scope: 'row'}, skillLink(skill, 'matrix-skill'), element('small', {}, area.title)),
        element('td', {class: 'matrix-grade'}, gradeLabel(skill.grade),
          element('small', {}, matrixFreshness(skill, context.freshness))),
        element('td', {class: 'matrix-stance'}, element('details', {class: 'matrix-verdict'},
          element('summary', {class: 'stance stance-' + stanceOrder.indexOf(skill.stance)}, skill.stance),
          paragraph(skill.verdict))),
        element('td', {class: 'matrix-risk'}, element('span', {class: 'matrix-field'}, 'Risk · '), skill.risk),
        ...surveyCells, element('td', {class: 'matrix-pilot'}, pilot)));
    }
    if (!selected.length) rows.append(element('tr', {}, element('td', {colspan: String(headerRow.cells.length), class: 'matrix-empty'},
      'No tasks match this selection. ', element('a', {href: routeHash('map', '', {...context, view: 'matrix', area: '', stance: '', freshness: '', pilots: false})}, 'Clear filters'))));
  }

  function dataNote() {
    const notes = [hasSurveyColumn
      ? 'After ' + unfilteredThreshold + ' Yes or No answers, “Used AI last time” shows the percentage who answered Yes. Until then, only the answer count is shown. Poll results do not affect grades.'
      : 'AI use appears after ' + unfilteredThreshold + ' Yes or No answers per task.'];
    if (!hasSurveyColumn && context.matrixSort?.replace(/^-/, '') === 'use') notes.push('Showing evidence-grade order until a share is available.');
    if (request && !report) notes.push('Checking survey data…');
    else if (unavailable) notes.push(report ? 'Refresh failed. Showing the last available data.' : 'Survey data could not be loaded.');
    if (report?.source === 'snapshot') notes.push('Public snapshot from ' + new Date(report.capturedAt).toLocaleString('en', {timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'}) + '.');
    if (report?.source === 'live' && (hasSurveyColumn || unavailable)) notes.push('Data checked ' + new Date(lastSuccessfulRead).toLocaleString('en', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'}) + '.');
    if (hasSurveyColumn || unavailable) notes.push('Checks every 30 seconds while open.');
    const status = byId('matrix-data-status');
    const message = notes.join(' ');
    if (status.textContent !== message) status.textContent = message;
    byId('matrix-results').href = routeHash('results', '', {...context, filters: {}});
  }

  function pauseChecks() {
    clearTimeout(timer);
    const previous = request;
    request = undefined;
    previous?.abort();
  }

  function hideMatrix() {
    matrixOpen = false;
    pauseChecks();
  }

  async function checkSignals(force = false) {
    if (!matrixOpen || document.hidden || request || (!force && Date.now() - lastCheck < pollRefreshInterval)) return;
    clearTimeout(timer);
    const current = new AbortController();
    request = current;
    const previousReport = report;
    const previousVisibility = hasSurveyColumn;
    dataNote();
    try {
      const next = await fetchAtlasResults(api, current.signal);
      if (request !== current) return;
      unavailable = isOlderSnapshot(next, report, lastSuccessfulRead);
      if (!unavailable) {
        report = next;
        hasSurveyColumn = entries.some(({skill}) => pendingCount(report.data.skills[skill.id]) || useShare(report.data.skills[skill.id]) !== null);
        lastSuccessfulRead = Date.now();
        onReport(report);
      }
    } catch {
      if (request !== current) return;
      unavailable = true;
    }
    request = undefined;
    lastCheck = Date.now();
    if (!matrixOpen || document.hidden || matrixView.closest('[hidden]')) return;
    timer = setTimeout(() => checkSignals(true), pollRefreshInterval);
    const reordered = effectiveSort().replace(/^-/, '') === 'use' && entries.some(({skill}) =>
      useShare(previousReport?.data.skills[skill.id]) !== useShare(report?.data.skills[skill.id]));
    if (hasSurveyColumn !== previousVisibility || reordered) {
      const active = rows.contains(document.activeElement) ? document.activeElement : null;
      const id = active?.closest('tr')?.dataset.id;
      const activeHeader = headers.get('use').head.contains(document.activeElement);
      const target = active?.matches('summary') ? 'summary' : active?.dataset.signal ? '[data-signal]' :
        active?.hash?.startsWith('#pilot/') ? 'a[href^="#pilot/"]' : '[data-skill]';
      const position = active?.getBoundingClientRect();
      const expanded = [...rows.querySelectorAll('details[open]')].map(item => item.closest('tr').dataset.id);
      renderRows();
      dataNote();
      for (const id of expanded) {
        const cell = rows.querySelector('tr[data-id="' + id + '"] details');
        if (cell) cell.open = true;
      }
      const row = id && rows.querySelector('tr[data-id="' + id + '"]');
      const item = row ? row.querySelector(target) || row.querySelector('[data-skill]') : active && rows.querySelector('.matrix-empty a');
      if (item) {
        item.focus({preventScroll: true});
        if (position.top >= document.querySelector('.top').offsetHeight && position.bottom <= innerHeight) {
          window.scrollBy(0, item.getBoundingClientRect().top - position.top);
        }
      }
      if (activeHeader && !hasSurveyColumn) headers.get('grade').head.querySelector('button').focus({preventScroll: true});
    } else {
      for (const link of rows.querySelectorAll('[data-signal]')) updateSignal(link);
      dataNote();
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!matrixOpen) return;
    if (document.hidden) pauseChecks();
    else checkSignals(true);
  });

  onPollSaved(() => {
    if (!matrixOpen) return;
    pauseChecks();
    checkSignals(true);
  });

  function showOverview(route) {
    context = route;
    overview.hidden = false;
    explorer.hidden = true;
    const current = mapView(route);
    matrixView.hidden = current !== 'matrix';
    byId('workflow-view').hidden = current !== 'workflow';
    competencyView.hidden = current !== 'competencies';
    for (const view of ['workflow', 'competencies', 'matrix']) {
      const link = byId('view-' + view);
      link.href = routeHash('map', '', {...route, view});
      if (view === mapView(route)) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (current !== 'matrix') {
      hideMatrix();
      if (current === 'competencies') competencies.show(route);
      else workflow.show(route);
      return;
    }
    const entering = !matrixOpen;
    matrixOpen = true;
    byId('matrix-rubric').href = routeHash('methods', 'rubric', route);
    byId('matrix-freshness').href = routeHash('methods', 'freshness', route);
    selectFreshness.value = route.freshness || '';
    const reason = byId('matrix-filter-note');
    reason.hidden = !route.freshness;
    if (route.freshness) reason.textContent = route.freshness === currentEvaluations
      ? 'These tasks have at least one current study of AI assistance. Check the grade for how closely the task matches.'
      : 'A match can be an evaluation, a risk study, a usage report or background information. Select “Current evaluations” to limit matches to recent assistance studies.';
    selectArea.value = route.area;
    selectStance.value = route.stance || '';
    onlyPilots.checked = Boolean(route.pilots);
    renderRows();
    dataNote();
    checkSignals(entering);
  }

  function fromSearch(id, route) {
    return lastPick?.kind === 'search' && lastPick.id === id && lastPick.link.isConnected && lastPick.view === mapView(route);
  }

  function restoreOverviewItem(id) {
    if (!index.has(id)) return false;
    const view = mapView(context);
    const pick = lastPick?.view === view && lastPick.id === id ? lastPick : null;
    const group = fromSearch(id, context) ? lastPick.link.parentElement : view === 'matrix' ? rows.querySelector('tr[data-id="' + id + '"]') :
      view === 'competencies' ? competencyView : byId(pick?.kind === 'finding' ? 'workflow-view' : 'workflow-skills');
    if (group?.hidden) return false;
    const skillItem = group?.querySelector('[data-skill="' + id + '"]' + (pick?.kind === 'finding' ? '[data-finding]' : ''));
    const item = pick?.kind === 'signal' ? group?.querySelector('[data-signal]') || skillItem :
      pick?.kind === 'pilot' ? group?.querySelector('a[href^="#pilot/"]') || skillItem : skillItem;
    if (!item) return false;
    item.focus({preventScroll: true});
    if (pick) {
      const top = Math.max(document.querySelector('.top').offsetHeight + 10, Math.min(pick.top, innerHeight - item.offsetHeight - 10));
      window.scrollBy(0, item.getBoundingClientRect().top - top);
    } else item.scrollIntoView({block: 'center'});
    return true;
  }

  function continueWorkflow(area, skill, route) {
    if (mapView(route) === 'competencies') {
      const group = competencies.selected(route);
      const position = group.tasks.findIndex(task => task.skill.id === skill.id);
      const next = position < 0 ? null : group.tasks[position + 1]?.skill;
      return element('nav', {class: 'workflow-next no-print', 'aria-label': 'Continue through the competency'},
        element('h3', {}, group.title), next
          ? element('a', {href: routeHash('map', next.id, route)}, 'Next task · ' + next.title + ' →')
          : element('a', {href: competencyRoute(route, group.id)}, 'See tasks in this dimension →'));
    }
    const step = nextWorkflowStep(areas, area, skill);
    const links = element('div', {class: 'workflow-next-links'});
    let heading;
    if (step.kind === 'skill') {
      heading = 'Next task in ' + area.title;
      links.append(element('a', {href: routeHash('map', step.skill.id, route)}, step.skill.title + ' →'));
    } else if (step.kind === 'stage') {
      heading = 'Next stage · ' + step.title;
      for (const nextArea of step.areas) links.append(element('a', {href: routeHash('map', '', {...route, view: 'workflow', stage: nextArea.id})}, nextArea.title + ' →'));
    } else {
      heading = 'Explore another work area';
      links.append(element('a', {href: routeHash('map', '', {...route, view: 'workflow', stage: ''})}, 'Back to the task workflow →'));
    }
    return element('nav', {class: 'workflow-next no-print', 'aria-label': 'Continue through the workflow'}, element('h3', {}, heading), links);
  }

  function showSkill(route) {
    const {area, skill} = index.get(route.skillId);
    context = route;
    overview.hidden = true;
    explorer.hidden = false;
    for (const group of menu.querySelectorAll('.area-group')) expand(group, group.dataset.area === area.id);
    for (const anchor of menu.querySelectorAll('[data-skill]')) {
      anchor.href = routeHash('map', anchor.dataset.skill, route);
      if (anchor.dataset.skill === skill.id) anchor.setAttribute('aria-current', 'page');
      else anchor.removeAttribute('aria-current');
    }

    const pilotPage = route.page === 'pilot';
    const printable = skillPage(skill.id) + (pilotPage ? '#pilot' : '');
    const shareUrl = location.hash.includes('?') ? location.href : new URL(printable, document.baseURI).href;
    const resultsUrl = routeHash('results', skill.id, route);
    const sharing = shareFooter(shareUrl, printable, pilotPage ? 'Share this pilot' : 'Share this task');
    const mainActions = element('div', {class: 'skill-main-actions'},
      element('a', {href: resultsUrl, class: 'button secondary'}, 'Poll results'));
    const actions = element('div', {class: 'skill-actions'}, mainActions);
    const metadata = element('div', {class: 'skill-meta'},
      element('a', {href: routeHash('methods', 'rubric', route)}, gradeLabel(skill.grade)),
      element('strong', {class: skill.stance === 'Avoid for now' ? 'caution' : ''},
        skill.id === 'protect-privacy' ? skill.stance + ' · AI-only release approval' : skill.stance),
      element('span', {}, 'Main risk · ' + skill.risk), element('span', {}, 'Reviewed ' + skill.lastReviewed));
    const recency = element('div', {class: 'skill-freshness'},
      element('a', {href: routeHash('methods', 'freshness', route)}, 'Source freshness'),
      ...freshnessSummary(skill).map(group => element('span', {}, group)));
    const mapping = element('div', {class: 'skill-freshness skill-dimensions'},
      ...skill.competencyLinks.map(({id}, i) => element('span', {},
        i ? 'Related · ' : 'AIHR · ', element('a', {href: competencyRoute(route, id)}, groups.get(id).title))));
    if (pilotPage) {
      detail.replaceChildren(paragraph(area.title + ' · Feasibility pilot', 'eyebrow skill-area'),
        element('h2', {id: 'skill-title', tabindex: '-1'}, skill.title), metadata, recency, mapping,
        paragraph(skill.verdict, 'skill-verdict'), pilotPlan(skill), actions, sharing);
      return;
    }
    const coverage = evidenceCoverage(skill);
    const sources = element('h3', {id: 'skill-sources', tabindex: '-1'}, 'Sources and limitations');
    const review = element('button', {class: 'text-control no-print', type: 'button', 'aria-controls': sources.id},
      'Review ' + coverage.label + ' ↓');
    review.addEventListener('click', () => {
      sources.focus({preventScroll: true});
      sources.scrollIntoView({block: 'start'});
    });
    const back = element('button', {class: 'text-control no-print', type: 'button'}, 'Back to evidence summary ↑');
    back.addEventListener('click', () => {
      review.focus({preventScroll: true});
      evidence.scrollIntoView({block: 'start'});
    });
    const evidence = element('section', {class: 'evidence-summary'},
      element('h4', {}, skill.grade === 'No direct evidence' ? 'What the sources cover' : 'What the strongest evidence shows'),
      paragraph(skill.evidenceSummary),
      element('div', {class: 'evidence-coverage'}, review, element('span', {}, coverage.scope)));
    const starter = element('details', {id: 'starter-tools'}, element('summary', {}, 'Starter prompt and checklist'),
      element('blockquote', {}, skill.starterPrompt), element('ul', {}, ...skill.checklist.map(item => element('li', {}, item))),
      downloadLink('downloads/checklists/' + skill.id + '.md', 'Download checklist ↓'));
    if (skill.pilot) {
      mainActions.prepend(element('a', {class: 'button primary', href: routeHash('pilot', skill.id, route)}, 'Pilot plan'));
    } else {
      const openStarter = element('button', {class: 'button primary', type: 'button', 'aria-controls': starter.id, 'aria-expanded': 'false'},
        'Starter prompt and checklist');
      openStarter.addEventListener('click', () => {
        starter.open = true;
        const summary = starter.querySelector('summary');
        summary.focus({preventScroll: true});
        summary.scrollIntoView({block: 'start'});
      });
      starter.addEventListener('toggle', () => openStarter.setAttribute('aria-expanded', String(starter.open)));
      mainActions.prepend(openStarter);
    }
    const editorial = element('section', {class: 'editorial-check'}, element('h4', {}, 'Using it in practice'),
      paragraph('Editorial guidance', 'eyebrow'), paragraph(skill.assessment),
      element('dl', {class: 'source-facts'},
        element('div', {}, element('dt', {}, 'Example of use'), element('dd', {}, skill.aiUse)),
        element('div', {}, element('dt', {}, 'Failure to watch'), element('dd', {}, skill.failureMode)),
        element('div', {}, element('dt', {}, 'Local check'), element('dd', {}, skill.outputCheck))),
      starter);
    detail.replaceChildren(
      paragraph(area.title, 'eyebrow skill-area'),
      element('h2', {id: 'skill-title', tabindex: '-1'}, skill.title),
      paragraph(skill.description, 'task-scope'), paragraph(skill.verdict, 'skill-verdict'),
      metadata, actions, recency, mapping);
    evidence.append(element('details', {class: 'grade-explanation'},
      element('summary', {}, 'Why this grade?'), paragraph(skill.gradeRationale)));
    // The poll appears only once the live API accepts this questionnaire.
    const pollSlot = element('div', {class: 'poll-slot'});
    detail.append(evidence, editorial);
    pollAccepting(api).then(accepting => {
      if (!accepting || !pollSlot.isConnected) return;
      const card = pollCard({skill, areas, resultsHref: resultsUrl, surveyHref: routeHash('survey', '', route)});
      pollSlot.replaceWith(card);
      // A hash link would change the route, so the jump scrolls instead.
      const jump = element('button', {type: 'button', class: 'text-control poll-jump'}, 'Quick poll ↓');
      jump.addEventListener('click', () => {
        card.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
        card.querySelector('.poll-choice')?.focus({preventScroll: true});
      });
      actions.append(jump);
    });
    if (skill.pilot) detail.append(element('a', {class: 'inline-pilot', href: routeHash('pilot', skill.id, route)},
      element('strong', {}, 'Feasibility pilot'), element('span', {}, skill.pilot.question + ' →')));
    detail.append(pollSlot, sources);
    for (const [role, heading] of [['Assistance evidence', 'Studies of AI assistance'], ['Risk evidence', 'Evidence on risks'],
      ['Usage signal', 'Observed use'], ['Context', 'Background and exposure']]) {
      const records = skill.evidence.filter(source => source.role === role);
      if (records.length) detail.append(element('section', {class: 'source-group'}, element('h4', {}, heading), ...records.map(sourceCard)));
    }
    detail.append(back, continueWorkflow(area, skill, route), sharing);
  }
  return {showOverview, showSkill, hideMatrix, fromSearch, restoreOverviewItem, focusWorkArea: workflow.focusArea, focusWorkAreaControl: workflow.focusStop,
    focusCompetency: competencies.focusPanel, competencyTitle: route => competencies.selected(route).title};
}
