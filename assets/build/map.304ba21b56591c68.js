import {element, paragraph, externalLink} from './ui.1aadd3ce1eb65207.js';
import {routeHash} from './routes.ddbcf9d78c39fbdd.js';
import {fetchAtlasResults} from './survey-data.5e8a3e51096c4978.js';
import {provenanceFlags, sourceDisplayValue} from './source-metadata.c50ae9187b3edb4b.js';

const grades = {A: 'Strong direct', B: 'Direct evaluation', C: 'Indirect evaluation', D: 'Preliminary'};
const gradeOrder = ['A', 'B', 'C', 'D', 'No direct evidence'];
const stanceOrder = ['Use with checks', 'Pilot first', 'Avoid for now'];
const columns = [['skill', 'Skill'], ['grade', 'Evidence grade'], ['stance', 'Recommendation'], ['risk', 'Main risk'], ['use', 'Any use'], ['pilot', 'Pilot']];
const percentage = new Intl.NumberFormat('en', {style: 'percent', maximumFractionDigits: 0});

function gradeLabel(grade) {
  return grades[grade] ? grade + ' · ' + grades[grade] : 'No direct evidence';
}

function skillPage(id) { return 'skills/' + encodeURIComponent(id) + '/'; }
function downloadLink(href, title) { return element('a', {href, download: ''}, title); }

function useShare(cell) {
  if (cell?.state !== 'available' || !cell.n || !Array.isArray(cell.counts)) return null;
  return 1 - cell.counts[0] / cell.n;
}

function sourceCard(source) {
  const block = element('section', {class: 'source evidence-record'},
    paragraph([source.directness, source.design, source.publicationStatus].filter(Boolean).join(' · '), 'source-meta'),
    externalLink(source.title, source.url),
    paragraph(source.author + ' · ' + source.year, 'byline'),
    element('dl', {class: 'source-facts'}, ...provenanceFlags.map(([key, label]) =>
      element('div', {}, element('dt', {}, label), element('dd', {}, sourceDisplayValue(source, key)))))
  );
  if (source.evaluationDate) {
    block.append(paragraph(source.model + ' · Evaluation date · ' + source.evaluationDate, 'note'));
  }
  if (source.observedPeriod) block.append(paragraph('Observations · ' + source.observedPeriod, 'note'));
  block.append(paragraph(source.finding), paragraph(source.limit, 'note'));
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
    element('h4', {}, skill.pilot.question), steps, downloadLink('downloads/pilots/' + skill.id + '.md', 'Download editable pilot worksheet ↓'));
}

function shareControl(url) {
  const button = element('button', {type: 'button', class: 'share-link'}, 'Copy link');
  const message = element('span', {class: 'share-status', role: 'status'});
  const box = element('div', {class: 'share-control'}, button, message);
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

export function createMap({areas, index, navigate, api}) {
  const byId = id => document.getElementById(id);
  const menu = byId('areas');
  const explorer = byId('map-explorer');
  const overview = byId('overview');
  const rows = byId('matrix-rows');
  const selectArea = byId('overview-area');
  const selectStance = byId('overview-stance');
  const onlyPilots = byId('overview-pilots');
  const detail = byId('detail');
  const entries = [...index.values()];
  let context = {};
  let report;
  let lastCheck = 0;
  let checking = false;
  let unavailable = false;
  byId('map-scope').textContent = areas.length + ' work areas · ' + entries.length + ' skills';

  function activate(event, page, id) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(page, id, context);
  }

  function skillLink(skill, className) {
    const link = element('a', {class: className, 'data-skill': skill.id, href: skillPage(skill.id)}, skill.title);
    link.addEventListener('click', event => activate(event, 'map', skill.id));
    return link;
  }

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

  const headers = new Map();
  for (const [key, title] of columns) {
    const indicator = element('span', {'aria-hidden': 'true', class: 'sort-indicator'});
    const button = element('button', {type: 'button', title: 'Sort by ' + title.toLowerCase()}, title, indicator);
    button.addEventListener('click', () => {
      const current = context.matrixSort || 'grade';
      const next = current === key ? '-' + key : current === '-' + key ? key : key === 'use' || key === 'pilot' ? '-' + key : key;
      navigate('map', '', {...context, matrixSort: next});
    });
    const head = element('th', {scope: 'col'}, button);
    headers.set(key, {head, indicator});
    byId('matrix-head').append(head);
  }

  function changeFilters() {
    navigate('map', '', {...context, area: selectArea.value, stance: selectStance.value, pilots: onlyPilots.checked});
  }
  for (const control of [selectArea, selectStance, onlyPilots]) control.addEventListener('change', changeFilters);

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
    else if (cell?.state === 'empty') link.textContent = 'n = 0';
    else if (cell?.state === 'suppressed') link.textContent = 'Below ' + report.data.threshold;
    else link.textContent = unavailable ? 'Unavailable' : 'Loading…';
  }

  function renderRows() {
    const sort = context.matrixSort || 'grade';
    const column = sort.replace(/^-/, '');
    const direction = sort.startsWith('-') ? -1 : 1;
    for (const [key, {head, indicator}] of headers) {
      if (key === column) head.setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending');
      else head.removeAttribute('aria-sort');
      indicator.textContent = key === column ? (direction === 1 ? '↑' : '↓') : '';
    }
    const selected = entries.filter(({area, skill}) => (!context.area || area.id === context.area) &&
      (!context.stance || skill.stance === context.stance) && (!context.pilots || skill.pilot));
    selected.sort(({skill: a}, {skill: b}) => {
      const left = columnValue(a, column);
      const right = columnValue(b, column);
      if (left === null && right !== null) return 1;
      if (right === null && left !== null) return -1;
      const comparison = typeof left === 'string' ? left.localeCompare(right) : left - right;
      return direction * comparison || a.title.localeCompare(b.title);
    });
    byId('matrix-scope').textContent = selected.length + ' of ' + entries.length + ' skills';
    rows.replaceChildren();
    for (const {area, skill} of selected) {
      const signal = element('a', {'data-signal': skill.id, href: routeHash('results', skill.id)});
      updateSignal(signal);
      const pilot = skill.pilot ? element('a', {href: routeHash('pilot', skill.id, context)}, 'Plan →') :
        element('span', {class: 'matrix-dash', 'aria-label': 'No worked pilot'}, '—');
      rows.append(element('tr', {'data-id': skill.id},
        element('th', {scope: 'row'}, skillLink(skill, 'matrix-skill'), element('small', {}, area.title)),
        element('td', {class: 'matrix-grade'}, gradeLabel(skill.grade)),
        element('td', {}, element('details', {class: 'matrix-verdict'},
          element('summary', {class: 'stance stance-' + stanceOrder.indexOf(skill.stance)}, skill.stance),
          paragraph(skill.verdict))),
        element('td', {}, skill.risk), element('td', {class: 'matrix-use'}, signal), element('td', {}, pilot)));
    }
    if (!selected.length) rows.append(element('tr', {}, element('td', {colspan: '6', class: 'matrix-empty'},
      'No skills match this selection. ', element('a', {href: '#map'}, 'Clear filters'))));
  }

  function dataNote() {
    let freshness = 'Checking responses…';
    if (report?.source === 'live') freshness = 'Live data checked ' + new Date(lastCheck).toLocaleTimeString('en', {hour:'numeric',minute:'2-digit'}) + '.';
    if (report?.source === 'snapshot') freshness = 'Saved public snapshot from ' + new Date(report.capturedAt).toLocaleString('en', {timeZone:'UTC'}) + ' UTC.';
    if (unavailable) freshness = 'Survey data could not be refreshed' + (report ? '. Showing the last available figures.' : '.');
    byId('matrix-data-note').textContent = 'Any use = at least one assisted case among a respondent’s last five eligible cases in four weeks. Volunteers visiting this atlas, all groups. Shares appear at n ≥ 10. ' + freshness;
  }

  async function checkSignals() {
    if (checking || Date.now() - lastCheck < 30000) return;
    checking = true;
    try {
      report = await fetchAtlasResults(api, {});
      unavailable = false;
    } catch { unavailable = true; }
    checking = false;
    lastCheck = Date.now();
    if (overview.hidden) return;
    if ((context.matrixSort || '').includes('use')) renderRows();
    else for (const link of rows.querySelectorAll('[data-signal]')) updateSignal(link);
    dataNote();
  }

  function showOverview(route) {
    context = route;
    overview.hidden = false;
    explorer.hidden = true;
    selectArea.value = route.area;
    selectStance.value = route.stance || '';
    onlyPilots.checked = Boolean(route.pilots);
    renderRows();
    dataNote();
    checkSignals();
  }

  function showSkill(route) {
    const {area, skill} = index.get(route.skillId);
    context = route;
    overview.hidden = true;
    explorer.hidden = false;
    explorer.querySelector('.back-link').href = routeHash('map', '', route);
    for (const group of menu.querySelectorAll('.area-group')) expand(group, group.dataset.area === area.id);
    for (const anchor of menu.querySelectorAll('[data-skill]')) {
      if (anchor.dataset.skill === skill.id) anchor.setAttribute('aria-current', 'page');
      else anchor.removeAttribute('aria-current');
    }

    const printable = skillPage(skill.id);
    const personalContext = Object.keys(route.filters).length > 0;
    const shareUrl = personalContext ? location.href : new URL(printable + (route.page === 'pilot' ? '#pilot' : ''), document.baseURI).href;
    const actions = element('div', {class: 'skill-actions'},
      element('a', {href: routeHash('survey', skill.id, route), class: 'button primary'}, 'Rate this skill'),
      element('a', {href: routeHash('results', skill.id, route), class: 'button secondary'}, 'View live responses'),
      shareControl(shareUrl), element('a', {class: 'text-control', href: printable}, 'Printable profile'));
    const evidence = element('section', {class: 'evidence-summary'},
      element('h4', {}, skill.grade === 'No direct evidence' ? 'No direct evidence yet' : 'What the strongest evidence shows'),
      paragraph(skill.evidenceSummary));
    const editorial = element('section', {class: 'editorial-check'}, element('h4', {}, 'Using it in practice'),
      paragraph('Editorial guidance', 'eyebrow'), paragraph(skill.assessment),
      element('dl', {class: 'source-facts'},
        element('div', {}, element('dt', {}, 'Failure to watch'), element('dd', {}, skill.failureMode)),
        element('div', {}, element('dt', {}, 'Local check'), element('dd', {}, skill.outputCheck))),
      element('details', {}, element('summary', {}, 'Starter prompt and checklist'),
        element('blockquote', {}, skill.starterPrompt), element('ul', {}, ...skill.checklist.map(item => element('li', {}, item))),
        downloadLink('downloads/checklists/' + skill.id + '.md', 'Download checklist ↓')));
    detail.replaceChildren(
      paragraph(area.title, 'eyebrow skill-area'),
      element('h2', {id: 'skill-title', tabindex: '-1'}, skill.title),
      paragraph(skill.verdict, 'skill-verdict'),
      element('div', {class: 'skill-meta'}, element('a', {href: '#methods/rubric'}, gradeLabel(skill.grade)),
        element('span', {}, skill.stance), element('span', {}, 'Main risk · ' + skill.risk),
        element('span', {}, 'Reviewed ' + skill.lastReviewed)));
    if (skill.gradeRationale) detail.append(element('p', {id: 'grade-rationale'},
      element('strong', {}, 'Grade rationale. '), skill.gradeRationale));
    detail.append(actions);
    if (route.page === 'pilot') detail.append(pilotPlan(skill));
    detail.append(evidence, editorial);
    if (skill.pilot && route.page !== 'pilot') detail.append(element('a', {class: 'inline-pilot', href: routeHash('pilot', skill.id, route)},
      element('strong', {}, 'Feasibility pilot'), element('span', {}, skill.pilot.question + ' →')));
    for (const [role, heading] of [['Assistance evidence', 'Studies of AI assistance'], ['Risk evidence', 'Evidence on risks'],
      ['Usage signal', 'Observed use'], ['Context', 'Background and exposure']]) {
      const records = skill.evidence.filter(source => source.role === role);
      if (records.length) detail.append(element('section', {class: 'source-group'}, element('h4', {}, heading), ...records.map(sourceCard)));
    }
  }
  return {showOverview, showSkill};
}
