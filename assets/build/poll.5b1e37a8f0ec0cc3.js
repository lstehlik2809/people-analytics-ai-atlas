import {element} from './ui.1aadd3ce1eb65207.js';
import {sendPoll} from './survey-data.700a73484c60c2c1.js';

export const useChoices = [['yes', 'Yes'], ['no', 'No'], ['not-recent', 'Haven’t done it in the past 3 months']];
export const outcomeChoices = [['light-edits', 'Usable with light edits'], ['substantial-fixes', 'Needed substantial fixes'],
  ['error-caught', 'Had an error I caught before using it'], ['not-usable', 'Not usable']];
export const reasonChoices = [['not-allowed', 'Not allowed, or the data is too sensitive'], ['not-useful', 'Not useful for this task'],
  ['no-habit', 'Didn’t think of it, or no suitable tool']];
export const policyChoices = [['yes', 'Yes'], ['restricted', 'Yes, with restrictions'], ['no', 'No'], ['unsure', 'Not sure']];
export const usePrompt = 'The last time you did this task, did you use generative AI?';
export const policyPrompt = 'Can you use generative AI with employee data at work?';
const followUps = {
  yes: ['outcome', 'How did the AI output hold up?', outcomeChoices],
  no: ['reason', 'What was the main reason?', reasonChoices]
};

const storageKey = 'atlas-quick-poll-v4';
const settle = 1200;
const messages = {
  saving: 'Saving…',
  saved: 'Saved anonymously. You can change your answers during this visit.',
  busy: 'The poll is busy. Your answers will be sent again in a minute.',
  retrying: 'The poll could not be reached. Retrying…',
  failed: 'Your answers could not be saved. Change an answer to try again.',
  rejected: 'The poll could not accept these answers.',
  'needs-skill': 'Answer at least one skill to save this.'
};

function fresh() {
  return {submissionId: crypto.randomUUID(), ratings: {}, policy: ''};
}

function load() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (typeof saved?.submissionId === 'string' && saved.ratings && typeof saved.ratings === 'object') {
      return {submissionId: saved.submissionId, ratings: saved.ratings, policy: saved.policy || ''};
    }
  } catch {}
  return fresh();
}

// One anonymous ballot per visit. Each answer resends the whole ballot under the same random code,
// so a visitor can revise or add answers without creating a second respondent.
const ballot = load();
const views = new Set();
let api = '';
let status = '';
let timer;
let sending = false;
let dirty = false;
let failures = 0;
let conflicts = 0;

function persist() {
  try { sessionStorage.setItem(storageKey, JSON.stringify(ballot)); } catch {}
}

function notify() {
  for (const view of views) {
    if (view.node.isConnected) view.update();
    else views.delete(view);
  }
}

function setStatus(next) {
  status = next;
  notify();
}

function schedule(delay = settle) {
  clearTimeout(timer);
  timer = setTimeout(flush, delay);
}

async function flush() {
  if (sending) { dirty = true; return; }
  if (!Object.keys(ballot.ratings).length) { setStatus(ballot.policy ? 'needs-skill' : ''); return; }
  sending = true;
  dirty = false;
  setStatus('saving');
  let result;
  try {
    result = await sendPoll(api, {version: 4, submissionId: ballot.submissionId, ratings: ballot.ratings,
      ...(ballot.policy ? {policy: ballot.policy} : {})});
  } catch {
    result = {state: 'failed'};
  }
  sending = false;
  if (dirty) return flush();
  if (result.state === 'saved') {
    failures = 0;
    setStatus('saved');
  } else if (result.state === 'conflict' && conflicts++ < 1) {
    // The code belongs to an older questionnaire in this tab. Start a new anonymous ballot.
    ballot.submissionId = crypto.randomUUID();
    persist();
    flush();
  } else if (result.state === 'busy') {
    setStatus('busy');
    schedule(60000);
  } else if (result.state === 'failed' && ++failures <= 3) {
    setStatus('retrying');
    schedule(4000 * failures);
  } else {
    failures = 0;
    setStatus(result.state === 'failed' ? 'failed' : 'rejected');
  }
}

export function answerFor(skillId) {
  return ballot.ratings[skillId];
}

export function pollAnswers() {
  return {...ballot.ratings};
}

export function pollPolicy() {
  return ballot.policy;
}

function record(skillId, answer) {
  if (answer) ballot.ratings[skillId] = answer;
  else delete ballot.ratings[skillId];
  persist();
  notify();
  schedule();
}

function choose(policy) {
  ballot.policy = policy;
  persist();
  notify();
  schedule();
}

function choiceGroup(label, choices, current, onChoose, className = '') {
  const group = element('div', {class: 'poll-choices ' + className, role: 'group', 'aria-label': label});
  const buttons = choices.map(([value, text]) => {
    const button = element('button', {type: 'button', class: 'poll-choice', 'data-value': value, 'aria-pressed': 'false'}, text);
    button.addEventListener('click', () => onChoose(value));
    return button;
  });
  group.append(...buttons);
  group.update = value => {
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.value === value));
  };
  group.update(current);
  return group;
}

// A two-tap question for one skill. Its follow-up appears only after "Yes" or "No".
export function questionBlock(skill, {title = false, id} = {}) {
  const node = element('div', {class: 'poll-question', 'data-skill': skill.id});
  if (id) { node.id = id; node.tabIndex = -1; }
  const prompt = element(title ? 'h4' : 'p', {class: 'poll-prompt'}, title ? skill.title : usePrompt);
  const uses = choiceGroup(title ? skill.title + ': ' + usePrompt : usePrompt, useChoices, answerFor(skill.id)?.used, used => {
    const previous = answerFor(skill.id);
    if (previous?.used === used) return;
    record(skill.id, {used});
    const next = node.querySelector('.poll-follow-up .poll-choice');
    if (next) next.focus({preventScroll: true});
  }, 'poll-uses');
  const followUp = element('div', {class: 'poll-follow-up'});
  let shown;
  function update() {
    const answer = answerFor(skill.id);
    uses.update(answer?.used);
    const spec = followUps[answer?.used];
    if (spec?.[0] !== shown) {
      shown = spec?.[0];
      followUp.replaceChildren();
      if (spec) {
        const [field, question, choices] = spec;
        const group = choiceGroup(skill.title + ': ' + question, choices, answer[field], value => {
          const current = answerFor(skill.id);
          record(skill.id, current[field] === value ? {used: current.used} : {used: current.used, [field]: value});
        }, 'poll-' + field);
        followUp.append(element('p', {class: 'poll-follow-prompt'}, question, element('span', {class: 'poll-optional'}, ' Optional')), group);
      }
    }
    followUp.hidden = !spec;
    followUp.querySelector('.poll-choices')?.update(spec ? answer[spec[0]] : undefined);
  }
  node.append(prompt);
  node.append(uses, followUp);
  views.add({node, update});
  update();
  return node;
}

export function policyBlock() {
  const node = element('div', {class: 'poll-question poll-policy'});
  const group = choiceGroup(policyPrompt, policyChoices, ballot.policy, value => choose(ballot.policy === value ? '' : value));
  node.append(element('p', {class: 'poll-prompt'}, policyPrompt, element('span', {class: 'poll-optional'}, ' Optional · asked once')), group);
  views.add({node, update: () => group.update(ballot.policy)});
  return node;
}

export function statusLine() {
  const node = element('p', {class: 'poll-status', role: 'status'});
  const update = () => { node.textContent = messages[status] || ''; };
  views.add({node, update});
  update();
  return node;
}

// Related skills, preferring the same work area, then the next ones in the workflow.
function relatedSkills(areas, area, skill, count = 3) {
  const start = areas.indexOf(area);
  const ordered = [...areas.slice(start), ...areas.slice(0, start)].flatMap(item => item.skills);
  return ordered.filter(item => item.id !== skill.id && !answerFor(item.id)).slice(0, count);
}

export function setPollApi(url) {
  api = url;
}

export function pollCard({skill, area, areas, resultsHref, surveyHref}) {
  const related = relatedSkills(areas, area, skill);
  const follow = element('div', {class: 'poll-after'});
  const card = element('section', {class: 'quick-poll no-print', 'aria-labelledby': 'poll-heading'},
    element('div', {class: 'poll-head'}, element('h4', {id: 'poll-heading'}, 'Quick poll'),
      element('span', {class: 'poll-meta'}, 'Anonymous · two taps · practitioner-reported')),
    questionBlock(skill), statusLine(), follow);
  let built = false;
  function update() {
    const answered = Boolean(answerFor(skill.id));
    follow.hidden = !answered;
    if (!answered || built) return;
    built = true;
    follow.append(element('p', {class: 'poll-thanks'}, 'Thank you. ',
      element('a', {href: resultsHref}, 'See what others said →')));
    if (!ballot.policy) follow.append(policyBlock());
    if (related.length) {
      follow.append(element('div', {class: 'poll-related'},
        element('p', {class: 'poll-related-head'}, 'While you’re here: the last time you did these related tasks, did you use generative AI?'),
        ...related.map(item => questionBlock(item, {title: true}))));
    }
    follow.append(element('p', {class: 'poll-more'}, element('a', {href: surveyHref}, 'Answer for more skills →')));
  }
  views.add({node: card, update});
  update();
  return card;
}
