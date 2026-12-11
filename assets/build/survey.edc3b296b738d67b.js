import {element} from './ui.1aadd3ce1eb65207.js';
import {routeHash} from './routes.4a822bbcc394e0ac.js';

export const scale = ['0%', '>0% to <25%', '25% to <50%', '50% to <75%', '75–100%'];

export const profiles = {
  teamSize: ['People Analytics team size', [['1', '1 person'], ['2-5', '2–5 people'], ['6-15', '6–15 people'], ['16+', '16+ people']]],
  companySize: ['Organization size', [['<250', 'Under 250 employees'], ['250-999', '250–999 employees'], ['1000-9999', '1,000–9,999 employees'], ['10000+', '10,000+ employees']]],
  hq: ['Headquarters region', [['africa', 'Africa'], ['asia', 'Asia'], ['europe', 'Europe'], ['latin-america-caribbean', 'Latin America & Caribbean'], ['north-america', 'North America'], ['oceania', 'Oceania'], ['distributed', 'Distributed / no single HQ']]]
};

const units = {
  'frame-decisions': 'Count each sponsor decision you helped scope once.',
  'design-measures': 'Count each measure for which you finished defining the outcome and eligible population.',
  'prioritize-work': 'Count each completed prioritization exercise once, even if you ranked several requests.',
  'query-hr-data': 'Count one completed data request, even if it took several queries.',
  'harmonize-jobs': 'Count each completed mapping assignment once, even if it covered several jobs.',
  'validate-data': 'Count each dataset or release you finished checking once.',
  'design-surveys': 'Count each survey item you finished drafting or revising.',
  'code-comments': 'Count each completed batch of comments you coded together once.',
  'interpret-feedback': 'Count each set of employee feedback for which you finished an interpretation.',
  'forecast-demand': 'Count each completed forecast once, including all its scenarios.',
  'evaluate-selection': 'Count each completed evaluation of a hiring model once.',
  'estimate-impact': 'Count each completed intervention evaluation once, including all its model runs.',
  'build-charts': 'Count each finished chart once, including any revisions.',
  'write-briefs': 'Count each finished briefing once, including any earlier drafts.',
  'support-adoption': 'Count each completed support request or session in which you helped a manager use an analysis.',
  'audit-fairness': 'Count each completed bias audit once, even if it covered several groups.',
  'protect-privacy': 'Count each completed privacy review of a dataset or proposed release once.',
  'monitor-ai': 'Count each completed assessment of AI use or outcomes once.',
  'write-analysis-code': 'Count each analysis coding task you finished in R or Python once, including debugging and review.',
  'synthesize-research': 'Count each research question for which you finished a literature synthesis.',
  'analyze-interviews': 'Count each completed analysis of a set of interviews once.',
  'document-data': 'Count each documentation task once, such as a data dictionary or a metric definition you finished.'
};

const receiptKey = 'atlas-last-assessment-v3';
const pendingKey = 'atlas-pending-assessment-v3';

function readSession(key) {
  try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
}

function saveSession(key, data) {
  try {
    if (data) sessionStorage.setItem(key, JSON.stringify(data));
    else sessionStorage.removeItem(key);
  } catch {
    // In browsers that disable tab storage, a pending request can still be retried in memory.
  }
}

function option(value, label) {
  return element('option', {value}, label);
}

function tally(answer) {
  if (answer.status === 'no-cases') return 'No completed cases';
  if (answer.status === 'unsure') return 'Unsure';
  if (answer.assisted === undefined) return 'AI use still needed';
  const count = `${answer.assisted} of ${answer.cases} with AI`;
  const checked = {none: 'none checked', some: 'some checked', all: 'all checked'};
  return answer.review ? `${count} · ${checked[answer.review]}` : count;
}

// A fresh case count changes which work is in scope. Ask for the numerator again.
function skillField(skill, answer, change, another, finish) {
  const field = element('fieldset', {class: 'skill-rating case-question', id: 'rate-' + skill.id, tabindex: '-1'});
  const unitId = 'case-unit-' + skill.id;
  const cases = element('select', {'data-field': 'cases', 'aria-describedby': unitId},
    option('', 'Skip this skill'), option('no-cases', 'No completed cases'), option('unsure', 'Unsure / can’t recall'),
    ...[1, 2, 3, 4].map(n => option(n, `${n} ${n === 1 ? 'case' : 'cases'}`)), option(5, '5 or more (use your last 5)'));
  cases.value = answer?.status ?? answer?.cases ?? '';
  const assisted = element('select', {'data-field': 'assisted'});
  const review = element('select', {'data-field': 'review'});
  const assistedText = element('span');
  const assistedLabel = element('label', {}, assistedText, assisted);
  const reviewLabel = element('label', {}, 'In how many AI-assisted cases did you or someone else check the AI work before using it? (optional)', review);

  function updateReview(value = '') {
    reviewLabel.hidden = !(Number(assisted.value) > 0);
    review.replaceChildren(option('', 'Skip this question'), option('none', 'None'));
    if (Number(assisted.value) >= 2) review.append(option('some', 'Some'));
    review.append(option('all', 'All'));
    review.value = value;
  }

  function updateAssisted(value = '') {
    const count = Number(cases.value);
    assistedLabel.hidden = !(count > 0);
    assistedText.textContent = count === 1 ? 'Did you use generative AI for that case?' : `For how many of those ${count || ''} cases did you use generative AI?`;
    assisted.replaceChildren(option('', 'Choose an answer'));
    for (let i = 0; i <= count; i++) {
      const label = count === 1 ? ['No', 'Yes'][i] : String(i);
      assisted.append(option(i, label));
    }
    assisted.value = value;
  }

  function record() {
    if (!cases.value) { change(null); return; }
    if (cases.value === 'no-cases' || cases.value === 'unsure') { change({status: cases.value}); return; }
    const rating = {cases: Number(cases.value)};
    if (assisted.value !== '') rating.assisted = Number(assisted.value);
    if (review.value) rating.review = review.value;
    change(rating);
  }

  updateAssisted(answer?.assisted);
  updateReview(answer?.review);
  cases.addEventListener('change', () => { updateAssisted(); updateReview(); record(); });
  assisted.addEventListener('change', () => { updateReview(); record(); });
  review.addEventListener('change', record);

  const add = element('button', {class: 'button secondary', type: 'button'}, 'Choose another skill');
  const done = element('button', {class: 'button secondary', type: 'button'}, 'Finish response');
  add.addEventListener('click', another);
  done.addEventListener('click', finish);
  field.append(element('legend', {}, skill.title),
    element('p', {class: 'case-unit', id: unitId}, units[skill.id] || 'Count each separate piece of work you completed once.'),
    element('div', {class: 'case-fields'}, element('label', {}, 'In the past four weeks, how many cases did you personally complete?', cases), assistedLabel, reviewLabel),
    element('details', {class: 'case-example'}, element('summary', {}, 'Example of AI use'), element('p', {}, skill.aiUse)),
    element('div', {class: 'case-actions'}, add, done));
  return field;
}

export function createSurvey({form, areas, api, onAccepted}) {
  const skills = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, skill])));
  const questions = form.querySelector('#survey-questions');
  const status = form.querySelector('#survey-status');
  const submit = form.querySelector('button[type="submit"]');
  const submitText = submit.textContent;
  const picker = element('select', {id: 'survey-skill'}, option('', 'Select a skill'));
  const resultsLink = element('a', {class: 'button secondary survey-results-link'});
  for (const area of areas) {
    picker.append(element('optgroup', {label: area.title}, ...area.skills.map(s => option(s.id, s.title))));
  }
  const editor = element('div');
  const summary = element('div', {class: 'case-summary'});
  form.querySelector('#survey-skills').append(
    element('div', {class: 'case-picker-row'}, element('label', {class: 'case-picker'}, 'Choose a skill to answer', picker), resultsLink),
    editor, summary);
  for (const [name, [title, options]] of Object.entries(profiles)) {
    form.querySelector('#survey-profile').append(element('label', {}, title,
      element('select', {name}, option('', 'Prefer not to say'), ...options.map(([value, label]) => option(value, label)))));
  }

  let receipt = readSession(receiptKey);
  const saved = readSession(pendingKey);
  let pending = saved?.ballot;
  let activeSkill = '';
  let context = {};
  const ratings = new Map();
  let sending = false;
  let retryAt = 0;
  let missingAnswer = '';

  function focusOn(node) {
    node.focus({preventScroll: true});
    node.scrollIntoView({block: 'center'});
  }

  function choose(id) {
    const hash = routeHash('survey', id, context);
    if (hash === location.hash) show(id, context);
    else location.hash = hash;
  }
  picker.addEventListener('change', () => choose(picker.value));

  function updateSummary() {
    summary.replaceChildren();
    summary.hidden = !ratings.size;
    if (!ratings.size) return;
    const list = element('ul');
    for (const [id, answer] of ratings) {
      const button = element('button', {class: 'case-edit', type: 'button'}, skills.get(id).title);
      button.setAttribute('aria-label', 'Edit answer for ' + skills.get(id).title);
      button.addEventListener('click', () => {
        if (activeSkill === id) focusOn(editor.querySelector('[data-field="cases"]'));
        else choose(id);
      });
      list.append(element('li', {}, button, element('span', {}, tally(answer))));
    }
    summary.append(element('h3', {}, 'Your answers'), list);
  }

  function show(id, route = {}) {
    context = route;
    activeSkill = skills.has(id) ? id : '';
    picker.value = activeSkill;
    resultsLink.href = routeHash('results', activeSkill, context);
    resultsLink.textContent = activeSkill ? 'View results for this skill' : 'Results for all skills';
    editor.replaceChildren();
    if (activeSkill) {
      editor.append(skillField(skills.get(id), ratings.get(id), answer => {
        if (answer) ratings.set(id, answer);
        else ratings.delete(id);
        status.textContent = '';
        updateSummary();
      }, () => focusOn(picker), () => {
        if (ratings.get(id)?.cases && ratings.get(id).assisted === undefined) {
          status.textContent = 'Choose how many cases involved AI, or select “Unsure / can’t recall”.';
          focusOn(editor.querySelector('[data-field="assisted"]'));
        } else focusOn(form.elements.namedItem('teamSize'));
      }));
      if (id === missingAnswer) {
        missingAnswer = '';
        requestAnimationFrame(() => {
          if (activeSkill === id) focusOn(editor.querySelector('[data-field="assisted"]'));
        });
      }
    }
  }

  function waitUntilRetry(deadline) {
    retryAt = deadline;
    submit.disabled = true;
    const delay = Math.max(1, Math.ceil((deadline - Date.now()) / 1000));
    status.textContent = `The survey is receiving too many submissions. Retry in ${delay} ${delay === 1 ? 'second' : 'seconds'} to send these same answers.`;
    setTimeout(() => {
      retryAt = 0;
      submit.disabled = false;
      status.textContent = 'You can now retry these same answers.';
    }, delay * 1000);
  }

  if (pending?.version === 3 && pending.ratings && pending.submissionId) {
    for (const [id, answer] of Object.entries(pending.ratings)) {
      if (skills.has(id)) ratings.set(id, answer);
    }
    for (const name of Object.keys(profiles)) form.elements.namedItem(name).value = pending[name] || '';
    questions.disabled = true;
    submit.textContent = 'Retry this submission';
    status.textContent = 'Confirmation is pending. Retry to confirm these same answers.';
    if (saved.retryAt > Date.now()) waitUntilRetry(saved.retryAt);
  } else pending = null;
  updateSummary();

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || Date.now() < retryAt) return;
    if (!pending) {
      if (!ratings.size) {
        status.textContent = 'Answer at least one skill. You can also report no completed cases or that you’re unsure.';
        focusOn(activeSkill ? editor.querySelector('[data-field="cases"]') : picker);
        return;
      }
      for (const [id, answer] of ratings) {
        if (answer.cases && answer.assisted === undefined) {
          // Show the missing answer even if it belongs to a different skill.
          missingAnswer = id;
          choose(id);
          status.textContent = `For “${skills.get(id).title}”, choose how many cases involved AI, or select “Unsure / can’t recall”.`;
          return;
        }
      }
      pending = {version: 3, submissionId: crypto.randomUUID(), ratings: Object.fromEntries(ratings)};
      for (const name of Object.keys(profiles)) {
        const value = form.elements.namedItem(name).value;
        if (value) pending[name] = value;
      }
      saveSession(pendingKey, {ballot: pending});
    }

    sending = true;
    const submittedSkill = activeSkill;
    const submittedContext = context;
    questions.disabled = true;
    submit.disabled = true;
    status.textContent = 'Submitting…';
    let acceptedSkill;
    try {
      const response = await fetch(api + '/responses', {
        method: 'POST', credentials: 'omit', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(pending), signal: AbortSignal.timeout(20000)
      });
      if (response.status === 429) {
        const raw = response.headers.get('Retry-After');
        const seconds = raw && /^\d+$/.test(raw) ? Number(raw) : (Date.parse(raw) - Date.now()) / 1000;
        const delay = Math.max(1, Math.ceil(Number.isFinite(seconds) ? seconds : 60));
        submit.textContent = 'Retry this submission';
        waitUntilRetry(Date.now() + delay * 1000);
        saveSession(pendingKey, {ballot: pending, retryAt});
        return;
      }
      if ([400, 409, 413, 415].includes(response.status)) {
        pending = null;
        saveSession(pendingKey, null);
        questions.disabled = false;
        submit.textContent = submitText;
        status.textContent = 'The survey could not accept these answers. Review your selections and submit again.';
        return;
      }
      if (!response.ok || (await response.json()).ok !== true) throw new Error('Unconfirmed submission');
      const {submissionId, ...answers} = pending;
      receipt = answers;
      saveSession(receiptKey, receipt);
      saveSession(pendingKey, null);
      acceptedSkill = Object.hasOwn(receipt.ratings, submittedSkill) ? submittedSkill : Object.keys(receipt.ratings)[0];
      pending = null;
      questions.disabled = false;
      form.reset();
      ratings.clear();
      updateSummary();
      show(activeSkill, context);
      status.textContent = '';
      submit.textContent = submitText;
    } catch {
      status.textContent = 'Confirmation is pending. Retry to confirm these same answers.';
      submit.textContent = 'Retry this submission';
    } finally {
      sending = false;
      submit.disabled = retryAt > Date.now();
    }
    if (acceptedSkill) onAccepted(acceptedSkill, submittedContext);
  });

  return {show, getReceipt: () => receipt};
}
