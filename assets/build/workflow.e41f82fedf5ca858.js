import {element, paragraph} from './ui.1aadd3ce1eb65207.js';
import {routeHash} from './routes.eb0fe19ee1a9de32.js';
import {currentEvaluations, matchesFreshness} from './source-metadata.829e4304370473b0.js';
import {gradeDistribution, gradeLabel, gradeName, oversightArea, workflowPhases} from './workflow-model.70dea1f477754eef.js';
export {oversightArea, workflowPhases};

const avoidStance = 'Avoid for now';

function gradeMark(grade, title, stance) {
  const letter = grade === 'No direct evidence' ? '' : grade;
  const className = stance === avoidStance ? 'grade-mark mark-caution' : 'grade-mark';
  return element('span', {class: className, 'data-grade': letter || 'none', 'aria-hidden': 'true', title}, letter);
}

function gradeText(grade) {
  const label = element('span', {}, gradeName(grade));
  if (grade !== 'No direct evidence') label.prepend(element('span', {class: 'sr-only'}, 'Grade ' + grade + ', '));
  return label;
}

function evidenceFinding(areas) {
  const skills = areas.flatMap(area => area.skills);
  const direct = skills.filter(skill => skill.grade === 'A' || skill.grade === 'B');
  const heading = direct.length === 1
    ? 'Our review found a direct test for 1 of ' + skills.length + ' tasks'
    : direct.length + ' of ' + skills.length + ' tasks have a direct evaluation in this review';
  const finding = paragraph('');
  if (direct.length === 1) {
    const skill = direct[0];
    if (skill.id === 'design-surveys') finding.append('Researchers tested ',
      element('a', {'data-skill': skill.id}, 'AI-drafted personality survey items'), ' with respondents (grade ' + skill.grade + '). ');
    else finding.append('The evaluation covers ', element('a', {'data-skill': skill.id}, skill.title), '. ');
  }
  finding.append(skills.some(skill => skill.grade === 'A') ? 'Grade A requires independent corroboration.' :
    'No task earned grade A.');
  const lead = element('div', {}, element('h3', {}, heading), finding);
  const recent = skills.filter(skill => matchesFreshness(skill, currentEvaluations));
  if (recent.length) {
    const comparison = paragraph('');
    comparison.append(element('a', {id: 'compare-current'},
      'Compare ' + recent.length + (recent.length === 1 ? ' task' : ' tasks') + ' with current evaluations (2026)'));
    comparison.append(recent.every(skill => skill.grade === 'C') ? '. The evidence is indirect.' : '.');
    lead.append(comparison);
  }
  const story = element('div', {id: 'workflow-finding', class: 'workflow-finding'}, lead);
  const implications = element('div', {class: 'workflow-implication'});
  const checked = skills.filter(skill => skill.stance === 'Use with checks');
  const current = checked.filter(skill => matchesFreshness(skill, currentEvaluations));
  if (checked.length) {
    const practical = paragraph('Of the ' + checked.length + ' tasks marked “Use with checks”, ');
    if (current.length) practical.append(element('a', {id: 'compare-checked'}, current.length + (current.length === 1 ? ' has' : ' have') + ' a current evaluation'));
    else practical.append('none have a current evaluation');
    practical.append('. The recommendation depends on how easily you can catch a mistake.');
    implications.append(practical);
    if (checked.some(skill => skill.id === 'query-hr-data')) {
      const example = paragraph('For example, check a ');
      example.append(element('a', {'data-skill': 'query-hr-data'}, 'workforce query'), ' against a known headcount and the counts for each team.');
      implications.append(example);
    }
  }
  if (implications.childElementCount) story.append(implications);
  return story;
}

export function createWorkflow(container, areas) {
  const byId = new Map(areas.map(area => [area.id, area]));
  const stops = new Map();
  function areaControl(id) {
    const area = byId.get(id);
    const marks = area.skills.map(skill => gradeMark(skill.grade, [skill.title, gradeLabel(skill.grade), skill.stance].join(' · '), skill.stance));
    const summary = gradeDistribution(area.skills).map(({label, count}) => label + ' (' + count + ')').join(', ');
    const link = element('a', {class: 'workflow-stop', 'data-work-area': id, 'aria-controls': 'workflow-skills'},
      element('span', {class: 'stop-name'}, area.title),
      element('span', {class: 'stop-grades', 'aria-hidden': 'true'}, ...marks),
      element('span', {class: 'sr-only'}, '. ' + area.skills.length + ' tasks. ' + summary + '.'));
    for (const skill of area.skills.filter(skill => skill.stance === avoidStance)) {
      const advice = element('span', {class: 'stop-advice'}, element('strong', {}, skill.stance));
      if (skill.id === 'protect-privacy') {
        advice.prepend(element('span', {class: 'sr-only'}, skill.title + '. '));
        advice.append(' · AI-only approval to release employee data');
      } else advice.append(' · ' + skill.title);
      link.append(advice);
    }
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
  const finding = evidenceFinding(areas);
  const compareChecked = finding.querySelector('#compare-checked');
  const compareCurrent = finding.querySelector('#compare-current');
  const findingLinks = finding.querySelectorAll('[data-skill]');
  for (const link of findingLinks) link.setAttribute('data-finding', '');
  const rubric = element('a', {class: 'workflow-method'}, 'How grades work');
  const skills = areas.flatMap(area => area.skills);
  const key = gradeDistribution(skills).map(({grade, label, count}) =>
    element('li', {}, gradeMark(grade, label), gradeText(grade), element('span', {class: 'key-count'}, '(' + count + ')')));
  if (skills.some(skill => skill.stance === avoidStance)) key.push(element('li', {class: 'key-recommendation'},
    element('span', {class: 'caution-symbol', 'aria-hidden': 'true'}, '!'),
    element('span', {class: 'sr-only'}, 'Editorial recommendation: '), avoidStance));
  const legend = element('div', {class: 'workflow-grade-key'},
    paragraph('Each mark is one task.'), element('ul', {'aria-label': 'Evidence grades, task counts and recommendation key'}, ...key), rubric);
  const methods = element('a', {class: 'workflow-method'}, 'About this workflow');
  const heading = element('h3', {id: 'workflow-area-title', tabindex: '-1'});
  const areaCount = paragraph('', 'eyebrow');
  const description = paragraph('', 'area-description');
  const chooseArea = element('a', {class: 'workflow-reselect'}, '↑ Choose another work area');
  const compareArea = element('a', {class: 'workflow-compare'}, 'Compare these tasks in the table →');
  const list = element('ul', {class: 'workflow-skill-list'});
  const intro = element('div', {class: 'workflow-area-intro'}, areaCount, heading, description,
    element('div', {class: 'workflow-area-actions'}, chooseArea, compareArea));
  const panel = element('section', {id: 'workflow-skills', 'aria-labelledby': heading.id, hidden: ''}, intro, list);
  const oversight = element('div', {class: 'workflow-oversight'}, paragraph('Across all stages', 'oversight-label'),
    governance, paragraph('Fairness, privacy and AI oversight', 'oversight-description'));
  const diagram = element('div', {class: 'workflow-diagram'},
    finding, legend,
    element('div', {class: 'workflow-caption'}, paragraph('Choose a work area.'), methods),
    sequence, oversight);
  container.append(diagram, panel);

  // Keep the visual, reading and keyboard order aligned when the phone layout changes.
  const implications = finding.querySelector('.workflow-implication');
  const compact = matchMedia('(max-width: 650px)');
  function placeNotes() {
    const active = document.activeElement;
    const beforeKey = compact.matches ? oversight : finding;
    if (legend.previousElementSibling !== beforeKey) beforeKey.after(legend);
    const notesParent = compact.matches ? diagram : finding;
    if (implications && implications.parentNode !== notesParent) notesParent.append(implications);
    if (active && active !== document.activeElement && (legend.contains(active) || implications?.contains(active))) {
      active.focus({preventScroll: true});
    }
  }
  compact.addEventListener('change', placeNotes);
  placeNotes();

  let selected;
  function focusStop(id) {
    const stop = stops.get(id);
    if (!stop) return false;
    stop.focus({preventScroll: true});
    stop.scrollIntoView({block: 'center'});
    return true;
  }
  function focusArea() {
    if (panel.hidden) return;
    heading.focus({preventScroll: true});
    if (intro.getBoundingClientRect().top < document.querySelector('.top').offsetHeight ||
      heading.getBoundingClientRect().top > innerHeight - 100) intro.scrollIntoView({block: 'start'});
  }
  diagram.addEventListener('click', event => {
    const stop = event.target.closest('[data-work-area]');
    if (stop && stop.hash === location.hash && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      focusArea();
    }
  });
  function show(route) {
    const area = byId.get(route.stage);
    for (const [id, stop] of stops) {
      stop.href = routeHash('map', '', {...route, view: 'workflow', stage: id});
      stop.setAttribute('aria-expanded', String(id === area?.id));
      if (id === area?.id) stop.setAttribute('aria-current', 'true');
      else stop.removeAttribute('aria-current');
    }
    methods.href = routeHash('methods', 'workflow', route);
    rubric.href = routeHash('methods', 'rubric', route);
    if (compareChecked) compareChecked.href = routeHash('map', '', {...route, view: 'matrix', stage: '', area: '',
      stance: 'Use with checks', pilots: false, freshness: currentEvaluations});
    if (compareCurrent) compareCurrent.href = routeHash('map', '', {...route, view: 'matrix', stage: '', area: '',
      stance: '', pilots: false, freshness: currentEvaluations});
    for (const link of findingLinks) link.href = routeHash('map', link.dataset.skill, {...route, view: 'workflow'});
    panel.hidden = !area;
    if (!area) return;
    chooseArea.href = routeHash('map', '', {...route, view: 'workflow', stage: ''});
    compareArea.href = routeHash('map', '', {...route, view: 'matrix', stage: area.id, area: area.id, stance: '', freshness: '', pilots: false});
    if (selected !== area) {
      selected = area;
      areaCount.textContent = area.skills.length + ' tasks in this area';
      heading.textContent = area.title;
      description.textContent = area.summary;
      list.replaceChildren();
      for (const skill of area.skills) {
        const link = element('a', {'data-skill': skill.id, class: 'workflow-skill'},
          element('strong', {}, skill.title), element('span', {class: 'skill-arrow', 'aria-hidden': 'true'}, '→'),
          element('span', {class: 'workflow-skill-meta'},
            element('span', {class: 'skill-grade'}, gradeMark(skill.grade, gradeLabel(skill.grade)),
              gradeText(skill.grade)),
            element('span', {class: 'skill-stance' + (skill.stance === avoidStance ? ' caution' : '')},
              element('span', {class: 'sr-only'}, 'Recommendation: '), skill.stance)),
          element('span', {class: 'workflow-skill-verdict'}, skill.verdict));
        list.append(element('li', {}, link));
      }
    }
    for (const link of list.querySelectorAll('[data-skill]')) link.href = routeHash('map', link.dataset.skill, {...route, view: 'workflow', stage: area.id});
  }
  return {show, focusArea, focusStop};
}
