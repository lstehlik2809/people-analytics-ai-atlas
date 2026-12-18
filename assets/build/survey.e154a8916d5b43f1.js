import {element} from './ui.1aadd3ce1eb65207.js';
import {routeHash} from './routes.eb0fe19ee1a9de32.js';
import {pollAccepting} from './survey-data.1c0a989f03e6ef78.js';
import {flushPendingPoll, groupPrompt, pollAnswers, policyBlock, questionBlock, setPollApi, statusLine, useDefinition} from './poll.3887d55741681ed2.js';

// Profile bands from earlier questionnaires. Old result links that carry them still parse.
export const profiles = {
  teamSize: ['People Analytics team size', [['1', '1 person'], ['2-5', '2–5 people'], ['6-15', '6–15 people'], ['16+', '16+ people']]],
  companySize: ['Organization size', [['<250', 'Under 250 employees'], ['250-999', '250–999 employees'], ['1000-9999', '1,000–9,999 employees'], ['10000+', '10,000+ employees']]],
  hq: ['Headquarters region', [['africa', 'Africa'], ['asia', 'Asia'], ['europe', 'Europe'], ['latin-america-caribbean', 'Latin America & Caribbean'], ['north-america', 'North America'], ['oceania', 'Oceania'], ['distributed', 'Distributed / no single HQ']]]
};

export function createSurvey({container, areas, api}) {
  setPollApi(api);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushPendingPoll();
  });
  const total = areas.reduce((count, area) => count + area.skills.length, 0);
  const progress = element('span', {class: 'poll-progress'});
  const resultsLink = element('a', {class: 'button secondary'}, 'See results');
  const body = element('div', {class: 'poll-page'});
  container.replaceChildren(body);
  const pinned = element('div', {class: 'poll-pinned'},
    element('strong', {}, groupPrompt),
    element('span', {}, 'Answer only the tasks you do. Skip the rest.'));
  let built = false;
  let checking;
  let latestRoute;

  // Read before either navigation path scrolls. A resize callback alone runs too late.
  function sizePrompt() {
    const height = pinned.getBoundingClientRect().height;
    if (height) body.style.setProperty('--poll-prompt-height', height + 'px');
  }

  function updateProgress() {
    const answered = Object.keys(pollAnswers()).length;
    progress.textContent = answered + ' of ' + total + ' tasks answered';
  }

  function build() {
    built = true;
    const groups = areas.map(area => element('section', {class: 'poll-area', 'aria-labelledby': 'poll-area-' + area.id},
      element('h3', {id: 'poll-area-' + area.id}, area.title),
      ...area.skills.map(skill => questionBlock(skill, {title: true, id: 'rate-' + skill.id}))));
    const descriptions = element('input', {type: 'checkbox'});
    descriptions.addEventListener('change', () => body.classList.toggle('show-descriptions', descriptions.checked));
    body.replaceChildren(
      pinned,
      element('p', {class: 'poll-definition'}, useDefinition),
      element('label', {class: 'poll-descriptions'}, descriptions, 'Show task descriptions'),
      ...groups,
      element('section', {class: 'poll-area poll-last', 'aria-labelledby': 'poll-workplace'},
        element('h3', {id: 'poll-workplace'}, 'Last, about your workplace'), policyBlock()),
      element('div', {class: 'poll-bar'}, element('div', {}, progress, statusLine()), resultsLink));
    sizePrompt();
    new ResizeObserver(sizePrompt).observe(pinned);
    body.addEventListener('click', event => {
      if (event.target.closest('.poll-choice')) updateProgress();
    });
  }

  function reveal(id) {
    const target = id && document.getElementById('rate-' + id);
    if (!target) return;
    target.focus({preventScroll: true});
    target.scrollIntoView({block: 'start'});
  }

  async function show(id, route = {}) {
    latestRoute = route;
    resultsLink.href = routeHash('results', id, route);
    if (built) { updateProgress(); sizePrompt(); return; }
    if (!checking) body.replaceChildren(element('p', {class: 'bench-note', role: 'status'}, 'Checking the poll…'));
    checking ??= pollAccepting(api);
    const accepting = await checking;
    if (route !== latestRoute) return;
    checking = undefined;
    if (built) return;
    if (accepting) {
      build();
      updateProgress();
      if (location.hash.startsWith('#survey')) reveal(id);
    } else {
      const retry = element('button', {class: 'button secondary', type: 'button'}, 'Retry poll');
      retry.addEventListener('click', () => show(id, route));
      body.replaceChildren(element('p', {class: 'bench-state', role: 'status'}, 'The quick poll could not be reached.'),
        retry,
        element('a', {href: routeHash('results', id, route)}, 'See the latest results →'));
    }
  }

  return {show};
}
