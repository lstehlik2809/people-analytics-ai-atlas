import {element} from './ui.js';
import {routeHash} from './routes.js';

export const scale = ['0%', '>0% to <25%', '25% to <50%', '50% to <75%', '75–100%'];

export const profiles = {
  teamSize: ['People Analytics team size', [['1', '1 person'], ['2-5', '2–5 people'], ['6-15', '6–15 people'], ['16+', '16+ people']]],
  companySize: ['Organization size', [['<250', 'Under 250 employees'], ['250-999', '250–999 employees'], ['1000-9999', '1,000–9,999 employees'], ['10000+', '10,000+ employees']]],
  hq: ['Headquarters region', [['africa', 'Africa'], ['asia', 'Asia'], ['europe', 'Europe'], ['latin-america-caribbean', 'Latin America & Caribbean'], ['north-america', 'North America'], ['oceania', 'Oceania'], ['distributed', 'Distributed / no single HQ']]]
};

const receiptKey = 'atlas-last-assessment-v2';
const pendingKey = 'atlas-pending-assessment-v2';

function readSession(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
}

function saveSession(key, data) {
  try {
    if (data) sessionStorage.setItem(key, JSON.stringify(data));
    else sessionStorage.removeItem(key);
  } catch {
    // The form still works in memory when the browser disables storage.
  }
}

function ratingField(skill) {
  const name = skill.id;
  const fieldset = element('fieldset', {class: 'skill-rating', id: 'rate-' + name, tabindex: '-1'});
  const descriptionId = 'example-' + name;
  const promptId = 'frequency-' + name;
  fieldset.setAttribute('aria-describedby', promptId + ' ' + descriptionId);
  fieldset.append(
    element('legend', {}, skill.title),
    element('p', {class: 'note', id: descriptionId}, element('strong', {}, 'Example of use. '), skill.aiUse)
  );
  const options = element('div', {class: 'frequency-choices'});
  for (const [index, label] of [...scale, 'No cases / unsure'].entries()) {
    const value = index < scale.length ? String(index + 1) : '';
    const input = element('input', {type: 'radio', name, value});
    input.defaultChecked = value === '';
    const choice = element('span', {}, label);
    if (value) choice.prepend(element('small', {'aria-hidden': 'true'}, value));
    options.append(element('label', {}, input, choice));
  }
  fieldset.append(element('p', {class: 'frequency-label', id: promptId}, 'Share of completed cases using generative AI in the past 90 days'), options);
  fieldset.append(element('div', {class: 'rating-actions'},
    element('a', {class: 'evidence-return', 'data-for-skill': name, href: routeHash('map', name)}, 'Evidence for this skill'),
    element('button', {class: 'rating-continue', type: 'button'}, 'Continue to submission ↓')));
  return fieldset;
}

export function createSurvey({form, areas, api, onAccepted}) {
  const skills = areas.flatMap(area => area.skills);
  const review = form.elements.namedItem('review');
  const status = form.querySelector('#survey-status');
  const submit = form.querySelector('button[type="submit"]');
  const questions = form.querySelector('#survey-questions');
  let activeSkill = '';
  let receipt = readSession(receiptKey);
  let pending = readSession(pendingKey);
  let sending = false;
  const groupNodes = new Map();

  for (const area of areas) {
    const details = element('details', {class: 'survey-area'}, element('summary', {}, area.title));
    for (const skill of area.skills) {
      details.append(ratingField(skill));
      groupNodes.set(skill.id, details);
    }
    form.querySelector('#survey-skills').append(details);
  }
  for (const [name, [title, options]] of Object.entries(profiles)) {
    const select = element('select', {name}, element('option', {value: ''}, 'Prefer not to say'),
      ...options.map(([value, label]) => element('option', {value}, label)));
    form.querySelector('#survey-profile').append(element('label', {}, title, select));
  }

  function updateReview() {
    const used = skills.some(skill => Number(form.elements.namedItem(skill.id).value) > 1);
    review.closest('fieldset').hidden = !used;
    review.disabled = !used;
    if (!used) review.value = '';
  }

  function restorePending() {
    for (const [id, value] of Object.entries(pending.ratings)) {
      if (groupNodes.has(id)) form.elements.namedItem(id).value = String(value);
    }
    updateReview();
    for (const name of ['review', ...Object.keys(profiles)]) {
      if (pending[name]) form.elements.namedItem(name).value = pending[name];
    }
    questions.disabled = true;
    submit.textContent = 'Retry this submission';
    status.textContent = 'Confirmation is pending. Retry to confirm these same answers.';
  }

  if (pending?.version === 2 && pending.ratings && pending.submissionId) restorePending();
  else {
    pending = null;
    updateReview();
  }

  form.addEventListener('change', updateReview);
  form.addEventListener('click', event => {
    if (!event.target.closest('.rating-continue')) return;
    const next = review.disabled ? form.elements.namedItem('teamSize') : review;
    next.focus({preventScroll: true});
    next.closest('fieldset').scrollIntoView({block: 'start'});
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending) return;
    if (!pending) {
      const data = new FormData(form);
      const ratings = {};
      for (const skill of skills) {
        const value = data.get(skill.id);
        if (value) ratings[skill.id] = Number(value);
      }
      if (!Object.keys(ratings).length) {
        status.textContent = 'Select a frequency for at least one skill to submit an assessment.';
        status.focus();
        return;
      }
      pending = {version: 2, submissionId: crypto.randomUUID(), ratings};
      for (const name of ['review', ...Object.keys(profiles)]) {
        if (data.get(name)) pending[name] = data.get(name);
      }
      saveSession(pendingKey, pending);
    }

    sending = true;
    questions.disabled = true;
    submit.disabled = true;
    status.textContent = 'Submitting…';
    try {
      const response = await fetch(api + '/responses', {
        method: 'POST', credentials: 'omit', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(pending), signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) {
        if ([400, 409, 413, 415].includes(response.status)) {
          pending = null;
          saveSession(pendingKey, null);
          questions.disabled = false;
          submit.textContent = 'Submit ratings';
          status.textContent = 'The survey could not accept these answers. Review your selections and submit again.';
          return;
        }
        throw new Error('Unconfirmed submission');
      }
      if ((await response.json()).ok !== true) throw new Error('Unconfirmed submission');
      const {submissionId, ...answers} = pending;
      receipt = answers;
      saveSession(receiptKey, receipt);
      saveSession(pendingKey, null);
      pending = null;
      questions.disabled = false;
      form.reset();
      updateReview();
      status.textContent = '';
      submit.textContent = 'Submit ratings';
      const selected = receipt.ratings[activeSkill] ? activeSkill : Object.keys(receipt.ratings)[0];
      onAccepted(selected);
    } catch {
      status.textContent = 'Confirmation is pending. Retry to confirm these same answers.';
      submit.textContent = 'Retry this submission';
    } finally {
      sending = false;
      submit.disabled = false;
    }
  });

  function show(skillId, context) {
    for (const link of form.querySelectorAll('.evidence-return')) link.href = routeHash('map', link.dataset.forSkill, context);
    activeSkill = skillId || '';
    const target = groupNodes.get(activeSkill) || groupNodes.values().next().value;
    for (const details of form.querySelectorAll('.survey-area')) details.open = details === target;
    for (const field of form.querySelectorAll('.skill-rating')) {
      field.classList.toggle('selected-skill', field.id === 'rate-' + activeSkill);
    }
  }

  return {show, getReceipt: () => receipt};
}
