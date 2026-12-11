import {element, paragraph} from './ui.1aadd3ce1eb65207.js';
import {routeHash} from './routes.c95a6bd92a73b89b.js';
import {gradeLabel} from './workflow-model.76efc44db94a3368.js';

// A skill has one primary dimension. Related links describe a different use of that skill.
export function groupCompetencies(competencies, areas) {
  const groups = new Map(competencies.map(item => [item.id, {...item, tasks: []}]));
  if (!groups.size || groups.size !== competencies.length) throw new Error('Invalid competency list');
  for (const area of areas) for (const skill of area.skills) {
    const ids = new Set();
    if (!skill.competencyLinks?.length) throw new Error('No AIHR mapping for ' + skill.id);
    for (const [i, {id, reason}] of skill.competencyLinks.entries()) {
      if (!groups.has(id) || ids.has(id) || !reason.trim()) throw new Error('Invalid AIHR mapping for ' + skill.id);
      ids.add(id);
      groups.get(id).tasks.push({skill, area, primary: i === 0, reason});
    }
  }
  for (const group of groups.values()) group.tasks.sort((a, b) => Number(b.primary) - Number(a.primary));
  return groups;
}

export function competencyRoute(context, dimension) {
  return routeHash('map', '', {...context, view: 'competencies', dimension});
}

export function createCompetencies(container, groups) {
  const all = [...groups.values()];
  const first = all[0];
  const compact = matchMedia('(max-width: 760px)');
  const controls = new Map();
  const menu = element('nav', {id: 'dimension-menu', 'aria-label': 'AIHR dimensions'});
  const toggle = element('button', {class: 'dimension-toggle', type: 'button',
    'aria-controls': menu.id, 'aria-expanded': 'false'}, 'Choose a dimension',
    element('span', {'aria-hidden': 'true'}, '⌄'));
  const sidebar = element('div', {class: 'dimension-picker'}, toggle, menu);
  const title = element('h3', {id: 'dimension-title', tabindex: '-1'});
  const panel = element('section', {class: 'dimension-panel', 'aria-labelledby': title.id});
  container.append(sidebar, panel);
  for (const [i, group] of all.entries()) {
    if (group.domain !== all[i - 1]?.domain) {
      menu.append(paragraph(group.domain, 'dimension-domain'));
    }
    const count = group.tasks.length;
    const link = element('a', {'data-dimension': group.id},
      element('span', {}, group.title),
      element('span', {class: 'dimension-count'}, String(count),
        element('span', {class: 'sr-only'}, count === 1 ? ' linked skill' : ' linked skills')));
    controls.set(group.id, link);
    menu.append(link);
  }
  function expand(open) {
    menu.hidden = compact.matches && !open;
    toggle.setAttribute('aria-expanded', String(!menu.hidden));
    toggle.firstChild.textContent = open ? 'Close dimensions' : 'Choose a dimension';
  }
  compact.addEventListener('change', () => expand(false));
  toggle.addEventListener('click', () => expand(menu.hidden));
  sidebar.addEventListener('keydown', event => {
    if (event.key === 'Escape' && compact.matches && !menu.hidden) {
      expand(false);
      toggle.focus();
    }
  });
  menu.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || link.hash !== location.hash || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    focusPanel();
  });

  function focusPanel() {
    expand(false);
    title.focus({preventScroll: true});
    container.scrollIntoView({block: 'start'});
  }

  function taskRow({skill, area, reason}, route) {
    const link = element('a', {class: 'dimension-task', 'data-skill': skill.id, href: routeHash('map', skill.id, route)},
      element('strong', {}, skill.title, element('span', {'aria-hidden': 'true'}, ' →')),
      element('span', {class: 'dimension-decision'}, gradeLabel(skill.grade)),
      element('span', {class: 'dimension-reason'}, reason),
      element('span', {class: 'dimension-task-area'}, area.title, ' · ',
        element('b', {class: skill.stance === 'Avoid for now' ? 'caution' : ''}, skill.stance)));
    return element('li', {}, link);
  }
  const selected = route => groups.get(route.dimension) || first;
  function show(route) {
    const group = selected(route);
    const context = {...route, view: 'competencies', dimension: group.id};
    expand(false);
    for (const [id, control] of controls) {
      control.href = competencyRoute(context, id);
      if (group.id === id) control.setAttribute('aria-current', 'page');
      else control.removeAttribute('aria-current');
    }
    title.textContent = group.title;
    panel.replaceChildren(element('div', {class: 'dimension-intro'},
      paragraph('AIHR · ' + group.domain, 'eyebrow'),
      element('a', {href: routeHash('methods', 'competencies', context)}, 'How we mapped the skills →')),
      title, paragraph(group.description, 'dimension-description'));
    for (const primary of [true, false]) {
      const tasks = group.tasks.filter(task => task.primary === primary);
      if (!tasks.length) continue;
      panel.append(element('h4', {}, primary ? 'Primary skills' : 'Related skills', ' · ' + tasks.length),
        element('ul', {class: 'dimension-tasks'}, ...tasks.map(task => taskRow(task, context))));
    }
    if (!group.tasks.length) {
      panel.append(element('h4', {}, 'Outside the current map'),
        paragraph('The atlas covers analytical work within a platform. It does not evaluate how AI helps a team choose or procure that platform.'),
        element('a', {href: competencyRoute(context, 'integration')}, 'Explore AI Solution Design & Integration →'));
    }
    panel.append(element('div', {class: 'dimension-footer'},
      paragraph('Each skill has one primary dimension and may also appear under related dimensions. Grades refer to AI assistance on the task.'),
      element('a', {href: 'downloads/competencies.csv', download: ''}, 'Download the mapping (CSV) ↓')));
  }
  return {show, focusPanel, selected};
}
