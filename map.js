import {element, paragraph, externalLink} from './ui.js';
import {routeHash} from './routes.js';

function sourceCard(source) {
  const block = element('div', {class: 'source'},
    element('span', {class: 'source-meta'}, [source.kind, source.author, source.year].join(' · ')),
    externalLink(source.title, source.url)
  );
  if (source.observedPeriod) {
    block.append(paragraph('Observation period · ' + source.observedPeriod, 'observation-period'));
  }
  block.append(paragraph(source.finding), paragraph(source.limit, 'note'));
  if (source.dataUrl) block.append(externalLink('View task-level data', source.dataUrl));
  return block;
}

function pilotPlan(pilot) {
  const steps = element('dl', {class: 'pilot-steps'});
  for (const [field, label] of [
    ['input', 'Input'], ['baseline', 'Baseline'], ['check', 'Who checks the work'],
    ['outcome', 'Measure of success'], ['stop', 'When to stop']
  ]) {
    steps.append(element('div', {}, element('dt', {}, label), element('dd', {}, pilot[field])));
  }
  return element('section', {class: 'pilot-plan'}, paragraph('Worked pilot', 'eyebrow'),
    element('h4', {}, pilot.question), steps);
}

function shareControl() {
  const button = element('button', {type: 'button', class: 'share-link'}, 'Copy link');
  const message = element('span', {class: 'share-status', role: 'status'});
  const box = element('div', {class: 'share-control'}, button, message);
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      message.textContent = 'Link copied';
    } catch {
      const field = element('input', {type: 'text', readonly: '', 'aria-label': 'Link to this skill', value: location.href});
      message.replaceChildren(field);
      field.focus();
      field.select();
    }
  });
  return box;
}

export function createMap({areas, index, navigate}) {
  const menu = document.getElementById('areas');
  const explorer = document.getElementById('map-explorer');
  const directory = document.getElementById('directory-rows');
  const overview = document.getElementById('overview');
  const selectArea = document.getElementById('overview-area');
  const plans = document.getElementById('pilot-list');
  const heroGrid = document.getElementById('hero-graphic');
  const detail = document.getElementById('detail');
  let context = {};

  function setExpanded(group, expanded) {
    group.querySelector('.area-button').setAttribute('aria-expanded', String(expanded));
    group.querySelector('.skill-list').hidden = !expanded;
  }

  for (const area of areas) {
    selectArea.append(element('option', {value: area.id}, area.title));
    const panelId = 'skills-' + area.id;
    const groupButton = element('button', {class: 'area-button', type: 'button', 'aria-controls': panelId, 'aria-expanded': 'false'},
      area.title, element('span', {'aria-hidden': 'true'}, '⌄'));
    const list = element('div', {class: 'skill-list', id: panelId, hidden: ''});
    for (const skill of area.skills) {
      list.append(element('a', {class: 'skill-button', 'data-skill': skill.id, href: routeHash('map', skill.id)}, skill.title));
    }
    const group = element('section', {class: 'area-group', 'data-area': area.id}, groupButton, list);
    groupButton.addEventListener('click', () => setExpanded(group, list.hidden));
    menu.append(group);

    const mini = element('span', {class: 'mini', 'aria-hidden': 'true'}, ...area.skills.map(() => element('i')));
    heroGrid.append(element('a', {class: 'graphic-cell', href: routeHash('map', '', {area: area.id})},
      mini, element('small', {}, area.title)));
  }

  selectArea.addEventListener('change', () => navigate('map', '', {...context, area: selectArea.value}));

  function showOverview(route) {
    context = route;
    overview.hidden = false;
    explorer.hidden = true;
    selectArea.value = route.area;
    plans.replaceChildren();
    directory.replaceChildren();

    for (const area of areas) {
      for (const skill of area.skills.filter(item => item.pilot)) {
        const card = element('a', {class: 'pilot-card', href: routeHash('pilot', skill.id, route)},
          paragraph('Worked pilot · ' + area.title, 'eyebrow'),
          element('h3', {}, skill.pilot.question),
          element('span', {class: 'pilot-cta'}, 'Open pilot plan →'));
        plans.append(card);
      }
      if (route.area && area.id !== route.area) continue;
      const group = element('section', {class: 'directory-group'},
        element('h4', {}, area.title), paragraph(area.summary, 'group-summary'));
      for (const skill of area.skills) {
        const check = element('details', {class: 'quick-check'}, element('summary', {}, 'Local output check'),
          paragraph(skill.outputCheck));
        group.append(element('div', {class: 'directory-row'},
          element('a', {class: 'directory-skill', href: routeHash('map', skill.id, route)}, skill.title, ' →'),
          element('div', {}, paragraph(skill.evidenceSummary), check)));
      }
      directory.append(group);
    }
  }

  function showSkill(route) {
    const {area, skill} = index.get(route.skillId);
    context = route;
    overview.hidden = true;
    explorer.hidden = false;
    explorer.querySelector('.back-link').href = routeHash('map', '', route);
    for (const group of menu.querySelectorAll('.area-group')) {
      setExpanded(group, group.dataset.area === area.id);
    }
    for (const anchor of menu.querySelectorAll('[data-skill]')) {
      anchor.href = routeHash('map', anchor.dataset.skill, route);
      if (anchor.dataset.skill === skill.id) anchor.setAttribute('aria-current', 'page');
      else anchor.removeAttribute('aria-current');
    }

    const actions = element('div', {class: 'skill-actions'},
      element('a', {href: routeHash('survey', skill.id, route), class: 'button primary'}, 'Rate this skill'),
      element('a', {href: routeHash('results', skill.id, route), class: 'button secondary'}, 'View live ratings'),
      shareControl());
    const summary = element('section', {class: 'evidence-summary'},
      element('h4', {}, 'What the evidence covers'), paragraph(skill.evidenceSummary));
    const application = element('div', {class: 'application'},
      element('strong', {}, 'Practical application'), paragraph(skill.assessment),
      element('strong', {}, 'How to check the output'), paragraph(skill.outputCheck));

    detail.replaceChildren(
      paragraph(area.title, 'eyebrow'),
      element('h3', {tabindex: '-1'}, skill.title),
      paragraph(skill.description, 'desc'), actions);
    if (route.page === 'pilot') detail.append(pilotPlan(skill.pilot));
    detail.append(summary);
    if (skill.pilot && route.page !== 'pilot') {
      detail.append(element('a', {class: 'inline-pilot', href: routeHash('pilot', skill.id, route)},
        element('strong', {}, 'Worked pilot'), element('span', {}, skill.pilot.question + ' →')));
    }
    detail.append(application, element('h4', {class: 'sources-title'}, 'Studies and data'),
      ...skill.evidence.map(sourceCard));
  }

  return {showOverview, showSkill};
}
