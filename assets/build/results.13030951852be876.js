import {element} from './ui.1aadd3ce1eb65207.js';
import {routeHash} from './routes.4a822bbcc394e0ac.js';
import {fetchAtlasResults, unfilteredThreshold} from './survey-data.700a73484c60c2c1.js';
import {answerFor, outcomeChoices, policyChoices, policyPrompt, reasonChoices, useChoices} from './poll.5b1e37a8f0ec0cc3.js';

const percent = new Intl.NumberFormat('en', {style: 'percent', maximumFractionDigits: 0});
const monthFormat = new Intl.DateTimeFormat('en', {month: 'short', year: 'numeric', timeZone: 'UTC'});
const timeFormat = new Intl.DateTimeFormat('en', {hour: 'numeric', minute: '2-digit', timeZoneName: 'short'});
const snapshotFormat = new Intl.DateTimeFormat('en', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'});
const outcomeKeys = outcomeChoices.map(([key]) => key);
const reasonKeys = reasonChoices.map(([key]) => key);
const policyKeys = policyChoices.map(([key]) => key);
const shortReasons = {'not-allowed': 'Not allowed or too sensitive', 'not-useful': 'Not useful for this task', 'no-habit': 'Didn’t think of it or no tool'};

export function wilsonInterval(successes, n) {
  const z = 1.959963984540054;
  const p = successes / n;
  const denominator = 1 + z * z / n;
  const center = (p + z * z / (2 * n)) / denominator;
  const margin = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denominator;
  return [successes === 0 ? 0 : center - margin, successes === n ? 1 : center + margin];
}

// Return counts in the given key order only for a disclosed, internally consistent summary.
export function disclosedCounts(summary, keys) {
  if (summary?.state !== 'available' || !Number.isSafeInteger(summary.n) || summary.n < unfilteredThreshold) return null;
  const counts = keys.map(key => summary.counts?.[key]);
  if (!counts.every(count => Number.isSafeInteger(count) && count >= 0)) return null;
  return counts.reduce((total, count) => total + count, 0) === summary.n ? counts : null;
}

function note(message, className = 'bench-note') {
  return element('p', {class: className}, message);
}

function collectionPeriod(period) {
  const month = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '') ? monthFormat.format(new Date(value + '-01T00:00:00Z')) : '';
  const first = month(period?.first);
  const last = month(period?.last);
  if (!first || !last) return '';
  return first === last ? first : first + ' – ' + last;
}

function withheld(summary) {
  if (summary?.state === 'empty') return 'No answers yet';
  if (summary?.state === 'suppressed') return 'Fewer than ' + unfilteredThreshold + ' answers';
  return 'Unavailable';
}

function distribution(labels, counts, caption) {
  const n = counts.reduce((total, count) => total + count, 0);
  const rows = labels.map((label, index) => {
    const share = counts[index] / n;
    const track = element('span', {class: 'bench-track', 'aria-hidden': 'true'},
      element('span', {class: 'bench-fill', style: 'width:' + share * 100 + '%'}));
    return element('tr', {}, element('th', {scope: 'row'}, label),
      element('td', {}, element('span', {class: 'bench-share'}, track, element('span', {}, percent.format(share)))),
      element('td', {class: 'bench-count'}, String(counts[index])));
  });
  return element('table', {class: 'bench-distribution'}, element('caption', {class: 'bench-sr-only'}, caption),
    element('thead', {}, element('tr', {}, element('th', {scope: 'col'}, 'Answer'),
      element('th', {scope: 'col'}, 'Share'), element('th', {scope: 'col', class: 'bench-count'}, 'Count'))),
    element('tbody', {}, ...rows));
}

function stack(counts, labels) {
  const n = counts.reduce((total, count) => total + count, 0);
  const parts = counts.map((count, index) => element('span', {class: 'bench-band-' + (index + 1), style: 'width:' + count / n * 100 + '%'}));
  const text = labels.map((label, index) => label + ' ' + percent.format(counts[index] / n)).join(', ');
  return element('div', {}, element('div', {class: 'bench-stack', 'aria-hidden': 'true'}, ...parts),
    element('span', {class: 'bench-stack-label', 'aria-hidden': 'true'}, element('strong', {}, percent.format(counts[0] / n)), ' light edits · n=' + n),
    element('span', {class: 'bench-sr-only'}, text + ' (n=' + n + ')'));
}

function useCell(skill) {
  const counts = disclosedCounts(skill, ['yes', 'no']);
  if (!counts) return null;
  const [yes] = counts;
  const [low, high] = wilsonInterval(yes, skill.n);
  return {yes, n: skill.n, share: yes / skill.n, interval: percent.format(low) + '–' + percent.format(high)};
}

function ownAnswer(id) {
  const answer = answerFor(id);
  if (!answer) return '';
  const label = (choices, key) => choices.find(([value]) => value === key)?.[1];
  return [label(useChoices, answer.used), label(outcomeChoices, answer.outcome), label(reasonChoices, answer.reason)].filter(Boolean).join(' · ');
}

export function createResults({container, areas, api, navigate}) {
  const skills = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, {area, skill}])));
  const skillSelect = element('select', {id: 'result-skill', name: 'skill'}, element('option', {value: ''}, 'All skills'),
    ...areas.map(area => element('optgroup', {label: area.title}, ...area.skills.map(skill => element('option', {value: skill.id}, skill.title)))));
  const pollLink = element('a', {class: 'button primary'}, 'Answer the quick poll');
  const refresh = element('button', {class: 'button secondary', type: 'button'}, 'Refresh');
  const statusNote = note('', 'bench-note bench-data-status');
  statusNote.setAttribute('role', 'status');
  const view = element('div', {id: 'result-view', class: 'bench-view'});
  container.replaceChildren(element('div', {class: 'atlas-results'},
    element('div', {class: 'bench-toolbar'}, element('label', {}, 'Skill', skillSelect), element('div', {class: 'bench-links'}, pollLink, refresh)),
    statusNote, view));

  let route = {};
  let report;
  let request;
  let failed = false;
  let checkedAt = 0;

  skillSelect.addEventListener('change', () => navigate('results', skillSelect.value, route));
  refresh.addEventListener('click', () => load());

  function describeSource() {
    if (request && !report) return 'Loading poll results…';
    const parts = [];
    if (failed) parts.push(report ? 'Refresh failed. Showing the last available data.' : 'Poll results could not be loaded.');
    if (report?.source === 'snapshot') parts.push('Public snapshot from ' + snapshotFormat.format(new Date(report.capturedAt)) + ' UTC.');
    if (report?.source === 'live') parts.push('Live data checked ' + timeFormat.format(new Date(checkedAt)) + '.');
    return parts.join(' ');
  }

  function followUpGroup(title, scope, summary, keys, choices) {
    const counts = disclosedCounts(summary, keys);
    return element('div', {class: 'bench-group', 'data-outcome': summary?.state || 'unavailable'}, element('h4', {}, title),
      note(scope, 'bench-scale-note'),
      counts ? distribution(choices.map(([, label]) => label), counts, title) : element('p', {class: 'bench-state'}, withheld(summary)));
  }

  function skillDetail(id) {
    const {area, skill} = skills.get(id);
    const data = report?.data.skills[id];
    const card = element('section', {class: 'bench-public bench-skill', 'aria-labelledby': 'result-skill-title'},
      element('p', {class: 'eyebrow'}, area.title), element('h3', {id: 'result-skill-title'}, skill.title));
    const use = useCell(data);
    if (use) {
      card.append(element('p', {class: 'bench-headline'}, element('strong', {}, percent.format(use.share)),
        ' used generative AI the last time they did this task'),
      note(use.yes + ' of ' + use.n + ' respondents · 95% Wilson interval ' + use.interval));
      if (data.notRecent?.state === 'available' && data.notRecent.n > 0) {
        const one = data.notRecent.n === 1;
        card.append(note(data.notRecent.n + (one ? ' other respondent has' : ' other respondents have') +
          ' not done this task in the past 3 months and ' + (one ? 'is' : 'are') + ' excluded from the share.'));
      }
    } else {
      card.append(element('p', {class: 'bench-state'}, withheld(data) + '. A share appears once ' + unfilteredThreshold +
        ' people have said whether they used AI the last time they did this task.'));
    }
    card.append(element('div', {class: 'bench-cards bench-compare'},
      followUpGroup('How the AI output held up', 'Among respondents who used AI and answered the follow-up.', data?.outcome, outcomeKeys, outcomeChoices),
      followUpGroup('Main reason for not using AI', 'Among respondents who did not use AI and answered the follow-up.', data?.reason, reasonKeys, reasonChoices)));
    const own = ownAnswer(id);
    if (own) card.append(element('p', {class: 'bench-personal'}, element('strong', {}, 'Your answer this visit: '), own));
    return card;
  }

  function overview() {
    const rows = [];
    for (const area of areas) {
      for (const skill of area.skills) {
        const data = report?.data.skills[skill.id];
        const use = useCell(data);
        const outcome = disclosedCounts(data?.outcome, outcomeKeys);
        const reason = disclosedCounts(data?.reason, reasonKeys);
        let topReason = element('span', {class: 'bench-missing'}, '—');
        if (reason) {
          const n = reason.reduce((total, count) => total + count, 0);
          const top = Math.max(...reason);
          const leaders = reasonKeys.filter((key, index) => reason[index] === top).map(key => shortReasons[key]);
          topReason = element('span', {}, leaders.join(' / '), element('span', {class: 'bench-missing'}, ' · ' + percent.format(top / n) + ' of ' + n));
        }
        rows.push(element('tr', {'data-id': skill.id},
          element('th', {scope: 'row'}, element('a', {href: routeHash('results', skill.id, route), 'data-result-skill': skill.id}, skill.title),
            element('small', {class: 'bench-area'}, area.title)),
          element('td', {}, use ? element('span', {class: 'bench-use'}, element('strong', {}, percent.format(use.share)),
            element('span', {class: 'bench-missing'}, ' n=' + use.n + ' · ' + use.interval)) : element('span', {class: 'bench-missing'}, withheld(data))),
          element('td', {}, outcome ? stack(outcome, outcomeChoices.map(([, label]) => label)) : element('span', {class: 'bench-missing'}, '—')),
          element('td', {}, topReason)));
      }
    }
    const legend = element('div', {class: 'bench-legend', 'aria-hidden': 'true'}, element('span', {}, 'How it held up:'),
      ...outcomeChoices.map(([, label], index) => element('span', {}, element('i', {class: 'bench-band-' + (index + 1)}), label)));
    return element('section', {class: 'bench-public', 'aria-labelledby': 'result-overview-title'},
      element('h3', {id: 'result-overview-title'}, 'All skills'),
      note('“Used AI last time” is the share of respondents who used generative AI the last time they did the task, with its 95% Wilson interval. People who had not done the task in the past 3 months are excluded. Every figure needs at least ' + unfilteredThreshold + ' answers.'),
      legend,
      element('table', {class: 'bench-overview-table'},
        element('caption', {class: 'bench-sr-only'}, 'Quick-poll results by skill'),
        element('thead', {}, element('tr', {}, element('th', {scope: 'col'}, 'Skill'), element('th', {scope: 'col'}, 'Used AI last time'),
          element('th', {scope: 'col'}, 'How it held up'), element('th', {scope: 'col'}, 'Main reason for not using'))),
        element('tbody', {}, ...rows)));
  }

  function policyCard() {
    const policy = report?.data.policy;
    const counts = disclosedCounts(policy, policyKeys);
    return element('section', {class: 'bench-review'}, element('h3', {}, policyPrompt),
      counts ? distribution(policyChoices.map(([, label]) => label), counts, policyPrompt) : element('p', {class: 'bench-state'}, withheld(policy)),
      note('Asked once per visit. It describes respondents’ workplaces, not a share of organizations.'));
  }

  function render() {
    statusNote.textContent = describeSource();
    if (!report) {
      view.replaceChildren();
      return;
    }
    const submissions = report.data.submissions;
    const period = collectionPeriod(report.data.collectionPeriod);
    const cohort = submissions?.state === 'available' ? submissions.n + ' anonymous ballots' + (period ? ' · ' + period : '') + '.' :
      submissions?.state === 'empty' ? 'No answers yet.' : 'Fewer than ' + unfilteredThreshold + ' ballots so far.';
    const parts = [element('p', {class: 'bench-receipt'}, element('strong', {}, cohort), ' ',
      'Volunteers report on their own recent work. The sample is self-selected, not representative and not part of the evidence grades. ',
      element('a', {href: routeHash('methods', 'survey', route)}, 'How the poll works →'))];
    if (route.skillId) parts.push(skillDetail(route.skillId));
    parts.push(overview(), policyCard());
    view.replaceChildren(...parts);
  }

  async function load() {
    request?.abort();
    const current = new AbortController();
    request = current;
    refresh.disabled = true;
    render();
    try {
      report = await fetchAtlasResults(api, current.signal);
      failed = false;
      checkedAt = Date.now();
    } catch {
      if (request !== current) return;
      failed = true;
    }
    if (request !== current) return;
    request = undefined;
    refresh.disabled = false;
    render();
  }

  function show(next) {
    route = next;
    skillSelect.value = route.skillId || '';
    pollLink.href = routeHash('survey', route.skillId, route);
    pollLink.textContent = route.skillId ? 'Answer for this skill' : 'Answer the quick poll';
    if (!report || Date.now() - checkedAt > 60000) load();
    else render();
  }

  function hide() {
    request?.abort();
    request = undefined;
    refresh.disabled = false;
  }

  function focusOverviewRow(id) {
    const link = view.querySelector('a[data-result-skill="' + id + '"]');
    if (!link) return false;
    link.focus({preventScroll: true});
    link.scrollIntoView({block: 'center'});
    return true;
  }

  return {show, hide, focusOverviewRow};
}
