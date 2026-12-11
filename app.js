const api = 'https://people-analytics-ai-atlas-survey.ludek-stehlik.workers.dev/api';
const $ = selector => document.querySelector(selector);
const theme = $('#theme');
const resultSkill = $('#result-skill');
const surveyForm = $('#survey-form');
const pages = ['map', 'results', 'survey', 'methods'];
const scale = ['No use', 'Exploring', 'Occasional use', 'Routine use', 'Embedded use'];
const levels = [
  'We do this work without AI.',
  'We have tried AI in demos or isolated tests.',
  'We use AI in live work on some occasions.',
  'AI is a regular part of this workflow.',
  'AI use is documented, reviewed and monitored.'
];
const profiles = {
  teamSize: ['People Analytics team size', [['1', '1 person'], ['2-5', '2–5 people'], ['6-15', '6–15 people'], ['16+', '16+ people']]],
  companySize: ['Organization size', [['<250', 'Under 250 employees'], ['250-999', '250–999 employees'], ['1000-9999', '1,000–9,999 employees'], ['10000+', '10,000+ employees']]],
  hq: ['Headquarters region', [['africa', 'Africa'], ['asia', 'Asia'], ['europe', 'Europe'], ['latin-america-caribbean', 'Latin America & Caribbean'], ['north-america', 'North America'], ['oceania', 'Oceania'], ['distributed', 'Distributed / no single HQ']]]
};

function element(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(options)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

const paragraph = (content, className = '') => element('p', {class: className}, content);
const link = (title, href) => element('a', {href, target: '_blank', rel: 'noopener noreferrer'}, title, ' →');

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

function sourceCard(source) {
  return element('div', {class: 'source'},
    element('span', {class: 'source-meta'}, [source.kind, source.author, source.year].filter(Boolean).join(' · ')),
    link(source.title, source.url),
    paragraph(source.finding),
    paragraph(source.limit, 'note'),
    ...(source.dataUrl ? [link('View task-level data', source.dataUrl)] : [])
  );
}

let activeSkill;
let openArea;
let runningRequest;
let resultData;
let resultKey;
let pendingBallot;
let page;
let index;

function chooseSkill(area, skill, focus) {
  activeSkill = skill.id;
  openArea = area.id;
  for (const group of document.querySelectorAll('.area-group')) {
    const expanded = group.dataset.area === openArea;
    group.querySelector('.area-button').setAttribute('aria-expanded', expanded);
    group.querySelector('.skill-list').hidden = !expanded;
  }
  for (const button of document.querySelectorAll('.skill-button')) {
    if (button.dataset.skill === activeSkill) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  }
  const goToResults = element('a', {href: '#results', class: 'button secondary'}, 'View live ratings →');
  goToResults.addEventListener('click', () => { resultSkill.value = skill.id; });
  const title = element('h3', {tabindex: '-1'}, skill.title);
  $('#detail').replaceChildren(
    paragraph(area.title, 'eyebrow'), title, paragraph(skill.description, 'desc'),
    element('div', {class: 'application'},
      element('strong', {}, 'Practical application'), paragraph(skill.assessment),
      element('strong', {}, 'How to check the output'), paragraph(skill.outputCheck)
    ),
    ...skill.evidence.map(sourceCard), goToResults
  );
  if (focus && matchMedia('(max-width:620px)').matches) {
    title.focus({preventScroll: true});
    $('#detail').scrollIntoView();
  }
}

function buildMap(areas) {
  areas.forEach((area, ordinal) => {
    const panelId = 'skills-' + area.id;
    const areaButton = element('button', {class: 'area-button', type: 'button', 'aria-controls': panelId, 'aria-expanded': 'false'},
      element('span', {}, element('span', {class: 'area-number', 'aria-hidden': 'true'}, String(ordinal+1).padStart(2, '0')), area.title),
      element('span', {'aria-hidden': 'true'}, '⌄')
    );
    const menu = element('div', {class: 'skill-list', id: panelId, hidden: ''});
    for (const skill of area.skills) {
      const button = element('button', {class: 'skill-button', type: 'button', 'data-skill': skill.id}, skill.title, element('span', {'aria-hidden': 'true'}, '→'));
      button.addEventListener('click', () => chooseSkill(area, skill, true));
      menu.append(button);
    }
    areaButton.addEventListener('click', () => {
      if (openArea === area.id) {
        openArea = undefined;
        areaButton.setAttribute('aria-expanded', 'false');
        menu.hidden = true;
        return;
      }
      chooseSkill(area, area.skills[0], false);
    });
    $('#areas').append(element('section', {class: 'area-group', 'data-area': area.id}, areaButton, menu));
    const mini = element('span', {class: 'mini', 'aria-hidden': 'true'}, ...area.skills.map(() => element('i')));
    const shortcut = element('button', {class: 'graphic-cell', type: 'button'}, mini, element('small', {}, area.title));
    shortcut.addEventListener('click', () => {
      chooseSkill(area, area.skills[0], false);
      if (location.hash !== '#map') location.hash = 'map';
      else $('#map').scrollIntoView();
      areaButton.focus({preventScroll: true});
    });
    $('#hero-graphic').append(shortcut);
  });
  chooseSkill(areas[0], areas[0].skills[0], false);
}

function buildProfile(target, filter) {
  for (const [name, [title, options]] of Object.entries(profiles)) {
    const select = element('select', {name}, element('option', {value: ''}, filter ? 'All responses' : 'Prefer not to say'),
      ...options.map(([value, label]) => element('option', {value}, label)));
    target.append(element('label', {}, title, select));
  }
}

function buildSurvey(areas) {
  $('#survey-scale').replaceChildren(...scale.map((label, index) => element('div', {},
    element('strong', {}, (index + 1) + ' · ' + label), element('br'), levels[index])));
  for (const [ordinal, area] of areas.entries()) {
    const group = element('details', {class: 'survey-area'}, element('summary', {}, area.title));
    group.open = ordinal === 0;
    for (const skill of area.skills) {
      const rating = element('fieldset', {class: 'rating'}, element('legend', {}, skill.title));
      for (const [i, label] of [...scale, 'Skip'].entries()) {
        const value = i < 5 ? i + 1 : '';
        const input = element('input', {type: 'radio', name: skill.id, value, 'aria-label': i < 5 ? value + ' · ' + label : 'Skip'});
        if (value === '') input.defaultChecked = true;
        rating.append(element('label', {}, input, element('span', {}, String(value || 'Skip'))));
      }
      group.append(rating);
    }
    $('#survey-skills').append(group);
  }
  buildProfile($('#survey-profile'), false);
}

function stateMessage(title, detail) {
  $('#result-view').replaceChildren(element('div', {class: 'empty'}, element('strong', {}, title), detail));
}

function renderResults() {
  const skill = resultData?.skills[resultSkill.value];
  if (!skill) return;
  if (skill.state === 'empty') {
    stateMessage('No ratings yet', 'Results will appear after responses arrive for this selection.');
    return;
  }
  if (skill.state === 'suppressed') {
    stateMessage('Too few ratings to display', 'Choose a broader selection or wait for at least five ratings.');
    return;
  }
  const {counts, n} = skill;
  const mean = counts.reduce((total, count, position) => total + count * (position + 1), 0) / n;
  const categoryAt = position => {
    let cumulative = 0;
    return counts.findIndex(count => (cumulative += count) >= position) + 1;
  };
  const lower = categoryAt(Math.floor((n + 1) / 2));
  const upper = categoryAt(Math.ceil((n + 1) / 2));
  const metrics = element('dl', {class: 'metrics'}, ...[
    ['Ratings', String(n)], ['Median', lower === upper ? String(lower) : lower + '–' + upper], ['Mean', mean.toFixed(1)]
  ].map(([label, value]) => element('div', {}, element('dt', {}, label), element('dd', {}, value))));
  const rows = counts.map((count, i) => {
    const percent = count / n * 100;
    return element('div', {class: 'bar-row', role: 'listitem'},
      element('span', {}, (i + 1) + ' · ' + scale[i]),
      element('div', {class: 'track', 'aria-hidden': 'true'}, element('div', {class: 'fill', style: 'width:' + percent + '%'})),
      element('span', {class: 'bar-value'}, count + ' · ' + new Intl.NumberFormat('en', {style: 'percent', maximumFractionDigits: 1}).format(count / n))
    );
  });
  $('#result-view').replaceChildren(metrics, element('div', {class: 'bars', role: 'list', 'aria-label': 'Rating distribution by count and share'}, ...rows));
}

async function refreshResults() {
  runningRequest?.abort();
  const request = new AbortController();
  runningRequest = request;
  const params = new URLSearchParams();
  for (const select of $('#results-filters').querySelectorAll('select')) {
    if (select.value) params.set(select.name, select.value);
  }
  const key = params.toString();
  const status = $('#live-status');
  if (resultKey !== key || !resultData) {
    resultData = undefined;
    stateMessage('Loading results', 'Fetching the latest responses.');
  }
  status.textContent = 'Updating…';
  try {
    const response = await fetch(api + '/results?' + key, {signal: request.signal, credentials: 'omit', cache: 'no-store'});
    if (!response.ok) throw new Error('Results unavailable');
    const data = await response.json();
    if (request.signal.aborted) return;
    resultKey = key;
    resultData = data;
    renderResults();
    status.textContent = 'Updated ' + new Date().toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  } catch (error) {
    if (error.name === 'AbortError') return;
    status.textContent = 'Update failed';
    if (!resultData) stateMessage('Results are temporarily unavailable', 'Use Refresh to try again.');
  }
}

surveyForm.addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(surveyForm);
  const ratings = Object.fromEntries([...index.keys()].flatMap(id => data.get(id) ? [[id, Number(data.get(id))]] : []));
  const status = $('#survey-status');
  if (!Object.keys(ratings).length) {
    status.textContent = 'Choose at least one rating.';
    return;
  }
  const categories = Object.fromEntries(Object.keys(profiles).flatMap(name => data.get(name) ? [[name, data.get(name)]] : []));
  const contents = JSON.stringify({ratings, ...categories});
  if (pendingBallot?.contents !== contents) pendingBallot = {contents, submissionId: crypto.randomUUID()};
  const button = $('#submit');
  button.disabled = true;
  status.textContent = 'Submitting…';
  try {
    const response = await fetch(api + '/responses', {
      method: 'POST', credentials: 'omit', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({submissionId: pendingBallot.submissionId, ratings, ...categories})
    });
    if (!response.ok) throw new Error('Submission failed');
    pendingBallot = undefined;
    surveyForm.reset();
    status.textContent = 'Ratings submitted.';
    for (const select of $('#results-filters').querySelectorAll('select')) select.value = '';
    resultData = undefined;
    resultSkill.value = Object.keys(ratings)[0];
    location.hash = 'results';
  } catch {
    status.textContent = 'We could not confirm submission. Please retry.';
  } finally {
    button.disabled = false;
  }
});

function navigate() {
  const requested = location.hash.slice(1);
  page = pages.includes(requested) ? requested : 'map';
  pages.forEach(id => { document.getElementById(id).hidden = id !== page; });
  const hero = $('.hero');
  hero.hidden = page !== 'map';
  for (const anchor of document.querySelectorAll('nav a')) {
    if (anchor.hash === '#' + page) anchor.setAttribute('aria-current', 'page');
    else anchor.removeAttribute('aria-current');
  }
  if (page === 'results') refreshResults();
  if (page !== 'map' || requested === 'map') document.getElementById(page).scrollIntoView();
}

try {
  const response = await fetch('evidence.json');
  if (!response.ok) throw new Error('Evidence unavailable');
  const {areas, frameworks} = await response.json();
  index = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, skill])));
  buildMap(areas);
  buildSurvey(areas);
  buildProfile($('#results-filters'), true);
  for (const area of areas) resultSkill.append(element('optgroup', {label: area.title}, ...area.skills.map(skill => element('option', {value: skill.id}, skill.title))));
  $('#frameworks').append(...frameworks.map(item => element('div', {class: 'source'}, link(item.title + ' · ' + item.year, item.url), paragraph(item.note, 'note'))));
  resultSkill.addEventListener('change', renderResults);
  $('#results-filters').addEventListener('change', refreshResults);
  $('#refresh').addEventListener('click', refreshResults);
  window.addEventListener('hashchange', navigate);
  if (location.hash) navigate();
  else $('nav a[href="#map"]').setAttribute('aria-current', 'page');
  setInterval(() => { if (page === 'results' && !document.hidden) refreshResults(); }, 15000);
} catch (error) {
  $('#detail').textContent = 'The skill map is temporarily unavailable. Reload the page to try again.';
  console.error(error);
}
