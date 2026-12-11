import {element, paragraph} from './ui.1aadd3ce1eb65207.js';
import {routeHash} from './routes.4a822bbcc394e0ac.js';

// Data foundations and employee listening share a stage. Governance spans the project.
export const workflowPhases = [
  ['Frame the question', ['consulting']],
  ['Gather evidence', ['data', 'listening']],
  ['Analyze', ['analysis']],
  ['Put findings to work', ['delivery']]
];
export const oversightArea = 'governance';

export function createWorkflow(container, areas) {
  const byId = new Map(areas.map(area => [area.id, area]));
  const stops = new Map();
  const areaLinks = [];
  function areaControl(id) {
    const area = byId.get(id);
    const link = element('a', {class: 'workflow-stop', 'data-work-area': id, 'aria-controls': 'workflow-skills'},
      element('span', {class: 'stop-marker', 'aria-hidden': 'true'}),
      element('span', {class: 'stop-name'}, area.title),
      element('span', {class: 'stop-count'}, area.skills.length + ' skills'));
    stops.set(id, link);
    return link;
  }
  const sequence = element('ol', {class: 'workflow-sequence', 'aria-label': 'Project stages'});
  for (const [i, [title, ids]] of workflowPhases.entries()) {
    sequence.append(element('li', {class: 'workflow-phase'},
      element('h3', {class: 'phase-label'}, element('span', {class: 'phase-number', 'aria-hidden': 'true'}, String(i + 1).padStart(2, '0')), title),
      element('div', {class: 'phase-stops' + (ids.length > 1 ? ' parallel' : '')},
        ...ids.map(areaControl), element('span', {class: 'phase-connector', 'aria-hidden': 'true'}))));
  }
  const governance = areaControl(oversightArea);
  const methods = element('a', {class: 'workflow-method'}, 'About this workflow');
  const heading = element('h3', {id: 'workflow-area-title', tabindex: '-1'});
  const areaCount = paragraph('', 'eyebrow');
  const description = paragraph('', 'area-description');
  const chooseArea = element('button', {class: 'workflow-reselect', type: 'button'}, '↑ Choose another work area');
  const compareArea = element('a', {class: 'workflow-compare'}, 'Compare these skills in the table →');
  const list = element('ul', {class: 'workflow-skill-list'});
  const panel = element('section', {id: 'workflow-skills', 'aria-labelledby': heading.id},
    element('div', {class: 'workflow-area-intro'}, areaCount, heading, description,
      element('div', {class: 'workflow-area-actions'}, chooseArea, compareArea)), list);
  const diagram = element('div', {class: 'workflow-diagram'},
    element('div', {class: 'workflow-caption'}, paragraph('Explore a typical PA project. Choose a work area to see its skills.'), methods),
    sequence,
    element('div', {class: 'workflow-oversight'}, paragraph('Across all stages', 'oversight-label'),
      governance, paragraph('Fairness, privacy and AI oversight', 'oversight-description')));
  container.append(diagram, panel);

  let selected;
  function focusArea() {
    heading.focus({preventScroll: true});
    const top = heading.getBoundingClientRect().top;
    if (top < document.querySelector('.top').offsetHeight || top > innerHeight - 100) heading.scrollIntoView({block: 'start'});
  }
  diagram.addEventListener('click', event => {
    const stop = event.target.closest('[data-work-area]');
    if (stop && stop.hash === location.hash && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      focusArea();
    }
  });
  chooseArea.addEventListener('click', () => {
    const stop = stops.get(selected.id);
    stop.focus({preventScroll: true});
    stop.scrollIntoView({block: 'center'});
  });

  function show(route) {
    const area = byId.get(route.stage) || byId.get('consulting');
    for (const [id, stop] of stops) {
      stop.href = routeHash('map', '', {...route, view: 'workflow', stage: id});
      if (id === area.id) stop.setAttribute('aria-current', 'true');
      else stop.removeAttribute('aria-current');
    }
    methods.href = routeHash('methods', 'workflow', route);
    compareArea.href = routeHash('map', '', {...route, view: 'matrix', stage: area.id, area: area.id, stance: '', pilots: false});
    if (selected !== area) {
      selected = area;
      areaCount.textContent = area.skills.length + ' skills in this area';
      heading.textContent = area.title;
      description.textContent = area.summary;
      list.replaceChildren();
      areaLinks.length = 0;
      for (const skill of area.skills) {
        const link = element('a', {'data-skill': skill.id, class: 'workflow-skill'},
          element('strong', {}, skill.title), element('span', {class: 'skill-arrow', 'aria-hidden': 'true'}, '→'),
          element('span', {class: 'workflow-skill-description'}, skill.description));
        areaLinks.push(link);
        list.append(element('li', {}, link));
      }
    }
    for (const link of areaLinks) link.href = routeHash('map', link.dataset.skill, {...route, view: 'workflow', stage: area.id});
  }
  return {show, focusArea};
}
