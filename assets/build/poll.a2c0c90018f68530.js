import {element} from './ui.1aadd3ce1eb65207.js';
import {pollVersion, sendPoll} from './survey-data.36f00998e56aa8b4.js';

export const useChoices = [['yes', 'Yes'], ['no', 'No'], ['not-recent', 'Haven’t done it in the past 3 months']];
export const outcomeChoices = [['light-edits', 'Usable with light edits'], ['substantial-fixes', 'Needed substantial fixes'],
  ['error-caught', 'Had an error I caught before using it'], ['not-usable', 'Not usable']];
export const reasonChoices = [['not-allowed', 'Not allowed, or the data is too sensitive'], ['not-useful', 'Not useful for this task'],
  ['no-habit', 'Didn’t think of it, or no suitable tool']];
export const policyChoices = [['yes', 'Yes'], ['restricted', 'Yes, with restrictions'], ['no', 'No'], ['unsure', 'Not sure']];
export const usePrompt = 'The last time you did this task, did you use generative AI?';
export const useDefinition = 'Count drafting, revising, analyzing or checking work with generative AI, even if you corrected the output.';
export const policyPrompt = 'Can you use generative AI with employee data at work?';
const followUps = {
  yes: ['outcome', 'How did the AI output hold up?', outcomeChoices],
  no: ['reason', 'What was the main reason?', reasonChoices]
};

const storageKey = 'atlas-quick-poll-v4';
const settle = 1200;
const messages = {
  pending: 'Changes pending…',
  saving: 'Saving…',
  saved: 'Saved anonymously. You can edit in this tab.',
  busy: 'Poll busy. Retrying in a minute.',
  retrying: 'Could not reach the poll. Retrying…',
  failed: 'Your changes are still unsaved.',
  rejected: 'The poll could not accept these answers.',
  'needs-skill': 'Answer at least one skill to save this.'
};

function load() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (typeof saved?.submissionId === 'string' && saved.ratings && typeof saved.ratings === 'object' && !Array.isArray(saved.ratings)) {
      // Older v4 tabs stored only the choices. Never replay a ballot with no pending-write marker.
      const state = Object.hasOwn(messages, saved.state) ? saved.state : '';
      return {submissionId: saved.submissionId, ratings: saved.ratings, policy: saved.policy || '',
        state: state === 'saving' ? 'pending' : state, retryAt: saved.retryAt || 0};
    }
  } catch {}
  return {submissionId: crypto.randomUUID(), ratings: {}, policy: '', state: '', retryAt: 0};
}

// One anonymous ballot per visit. Each answer resends the whole ballot under the same random code,
// so a visitor can revise or add answers without creating a second respondent.
const ballot = load();
const views = new Set();
const savedListeners = new Set();
let api = '';
let timer;
let sending = false;
let failures = 0;
let conflicts = 0;

export function getPollStatus() {
  return ballot.state;
}

export function onPollSaved(listener) {
  savedListeners.add(listener);
  return () => savedListeners.delete(listener);
}

function notify() {
  for (const view of views) {
    if (view.node.isConnected) view.update();
    else views.delete(view);
  }
}

function setStatus(next, retryAt = 0) {
  ballot.state = next;
  ballot.retryAt = retryAt;
  try { sessionStorage.setItem(storageKey, JSON.stringify(ballot)); } catch {}
  notify();
}

function schedule(delay) {
  clearTimeout(timer);
  timer = setTimeout(flush, delay);
}

function changed() {
  failures = 0;
  if (!Object.keys(ballot.ratings).length) {
    setStatus(ballot.policy ? 'needs-skill' : '');
    return;
  }
  if (ballot.state === 'busy' && ballot.retryAt > Date.now()) {
    setStatus('busy', ballot.retryAt);
    return;
  }
  setStatus('pending');
  if (!sending) schedule(settle);
}

export function flushPendingPoll() {
  if (ballot.state === 'pending') return flush();
}

async function flush() {
  if (!api || sending || !Object.keys(ballot.ratings).length) return;
  clearTimeout(timer);
  sending = true;
  setStatus('saving');
  let result;
  try {
    result = await sendPoll(api, {version: pollVersion, submissionId: ballot.submissionId, ratings: ballot.ratings,
      ...(ballot.policy ? {policy: ballot.policy} : {})});
  } catch {
    result = {state: 'failed'};
  }
  sending = false;
  if (result.state === 'busy') {
    setStatus('busy', Date.now() + 60000);
    schedule(60000);
    return;
  }
  // Edits during the request have already been persisted as pending. Serialize writes
  // so an older acknowledgment can never mark a newer choice as saved.
  if (ballot.state === 'pending') return flush();
  if (result.state === 'saved') {
    failures = 0;
    conflicts = 0;
    setStatus('saved');
    for (const listener of savedListeners) listener();
  } else if (result.state === 'conflict' && conflicts++ < 1) {
    // The code belongs to an older questionnaire in this tab. Start a new anonymous ballot.
    ballot.submissionId = crypto.randomUUID();
    return flush();
  } else if (result.state === 'failed' && ++failures <= 3) {
    const delay = 4000 * failures;
    setStatus('retrying', Date.now() + delay);
    schedule(delay);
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
  ballot.ratings[skillId] = answer;
  changed();
}

function choose(policy) {
  ballot.policy = policy;
  changed();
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
  const uses = choiceGroup(skill.title + ': ' + usePrompt, useChoices, answerFor(skill.id)?.used, used => {
    const previous = answerFor(skill.id);
    if (previous?.used === used) return;
    record(skill.id, {used});
    node.querySelector('.poll-follow-up .poll-choice')?.focus();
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
        const group = choiceGroup(skill.title + ': ' + question + ' Optional', choices, answer[field], value => {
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
  const group = choiceGroup(policyPrompt + ' Optional', policyChoices, ballot.policy, value => choose(ballot.policy === value ? '' : value));
  node.append(element('p', {class: 'poll-prompt'}, policyPrompt, element('span', {class: 'poll-optional'}, ' Optional · asked once')), group);
  views.add({node, update: () => group.update(ballot.policy)});
  return node;
}

export function statusLine() {
  const node = element('p', {class: 'poll-status', role: 'status'});
  const retry = element('button', {type: 'button', class: 'poll-retry'}, 'Retry save');
  retry.addEventListener('click', () => {
    node.tabIndex = -1;
    node.focus({preventScroll: true});
    flush();
  });
  const update = () => {
    if (node.dataset.state === ballot.state) return;
    node.dataset.state = ballot.state;
    node.textContent = messages[ballot.state] || '';
    if (ballot.state === 'failed' || ballot.state === 'rejected') node.append(' ', retry);
  };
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
  if (ballot.state === 'pending') schedule(0);
  if (ballot.state === 'busy' || ballot.state === 'retrying') schedule(Math.max(0, ballot.retryAt - Date.now()));
}

export function pollCard({skill, area, areas, resultsHref, surveyHref}) {
  const related = relatedSkills(areas, area, skill);
  const follow = element('div', {class: 'poll-after'});
  const card = element('section', {class: 'quick-poll no-print', 'aria-labelledby': 'poll-heading'},
    element('div', {class: 'poll-head'}, element('h4', {id: 'poll-heading'}, 'Quick poll'),
      element('span', {class: 'poll-meta'}, 'Anonymous · saves as you answer')),
    element('p', {class: 'poll-task'}, skill.title),
    element('p', {class: 'poll-definition'}, useDefinition),
    element('details', {class: 'poll-privacy'},
      element('summary', {}, 'What gets saved?'),
      element('p', {}, 'The poll stores your answers, the collection month and a hash of a random code. This tab keeps the code and your answers so you can edit them until you close it. The poll stores no names, email addresses or IP addresses. GitHub and Cloudflare process network traffic.')),
    questionBlock(skill), statusLine(), follow);
  let built = false;
  function update() {
    const answered = Boolean(answerFor(skill.id));
    follow.hidden = !answered;
    if (!answered || built) return;
    built = true;
    follow.append(element('p', {class: 'poll-thanks'},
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
