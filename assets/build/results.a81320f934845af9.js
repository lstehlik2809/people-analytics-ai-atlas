import {gradeLabel} from './workflow-model.70dea1f477754eef.js';
import {jeffreysInterval} from './poll-interval.8a2bf1cce43cf338.js';
import {element} from './ui.1aadd3ce1eb65207.js';
import {routeHash} from './routes.eb0fe19ee1a9de32.js';
import {disclosedCounts, fetchAtlasResults, isOlderSnapshot, pollRefreshInterval, pendingCount, unfilteredThreshold} from './survey-data.1c0a989f03e6ef78.js';
import {answerFor, flushPendingPoll, onPollSaved, statusLine, outcomeChoices, policyChoices, policyPrompt, reasonChoices, useChoices} from './poll.3887d55741681ed2.js';

const percent = new Intl.NumberFormat('en', {style: 'percent', maximumFractionDigits: 0});
const monthFormat = new Intl.DateTimeFormat('en', {month: 'short', year: 'numeric', timeZone: 'UTC'});
const timeFormat = new Intl.DateTimeFormat('en', {hour: 'numeric', minute: '2-digit', timeZoneName: 'short'});
const snapshotFormat = new Intl.DateTimeFormat('en', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'});
const outcomeKeys = outcomeChoices.map(([key]) => key);
const reasonKeys = reasonChoices.map(([key]) => key);
const policyKeys = policyChoices.map(([key]) => key);
const shortReasons = {'not-allowed': 'Not allowed or too sensitive', 'not-useful': 'Not useful for this task', 'no-habit': 'Didn’t think of it or no tool'};

const endpoint = new Intl.NumberFormat('en', {style: 'percent', maximumFractionDigits: 1});

function formatBound(value) {
  // A continuous beta posterior has no point mass at zero or one.
  if (value < 0.001) return '<0.1%';
  if (value > 0.999) return '>99.9%';
  return endpoint.format(value);
}

export {disclosedCounts};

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

function progress(n) {
  const remaining = unfilteredThreshold - n;
  return n + (n === 1 ? ' answer' : ' answers') + ' so far. ' + remaining + ' more to show the breakdown.';
}

function withheld(summary) {
  if (pendingCount(summary)) return progress(summary.n);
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
  const [low, high] = jeffreysInterval(yes, skill.n);
  return {yes, n: skill.n, share: yes / skill.n, low, high, interval: formatBound(low) + ' to ' + formatBound(high)};
}

function usePlot({share, yes, n, low, high, interval}) {
  const scale = element('div', {class: 'bench-scale', 'aria-hidden': 'true'},
    element('span', {class: 'bench-range', style: 'left:' + low * 100 + '%;right:' + (1 - high) * 100 + '%'}),
    element('span', {class: 'bench-point', style: 'left:' + share * 100 + '%'}));
  return element('div', {class: 'bench-use'},
    element('strong', {}, percent.format(share)), ' · ' + yes + ' of ' + n, scale,
    element('span', {class: 'bench-missing'}, '95% credible interval ' + interval));
}

function ownAnswer(id) {
  const answer = answerFor(id);
  if (!answer) return '';
  const label = (choices, key) => choices.find(([value]) => value === key)?.[1];
  return [label(useChoices, answer.used), label(outcomeChoices, answer.outcome), label(reasonChoices, answer.reason)].filter(Boolean).join(' · ');
}

export function createResults({container, areas, api, navigate, onReport}) {
  const skills = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, {area, skill}])));
  const skillSelect = element('select', {id: 'result-skill', name: 'skill'}, element('option', {value: ''}, 'All tasks'),
    ...areas.map(area => element('optgroup', {label: area.title}, ...area.skills.map(skill => element('option', {value: skill.id}, skill.title)))));
  const pollLink = element('a', {class: 'button primary'}, 'Answer the quick poll');
  const refresh = element('button', {class: 'button secondary', type: 'button'}, 'Refresh');
  const statusNote = note('', 'bench-note bench-data-status');
  statusNote.setAttribute('role', 'status');
  const view = element('div', {id: 'result-view', class: 'bench-view'});
  container.replaceChildren(element('div', {class: 'atlas-results'},
    element('div', {class: 'bench-toolbar'}, element('label', {}, 'Task', skillSelect), element('div', {class: 'bench-links'}, pollLink, refresh)),
    statusLine(), statusNote, view));

  let route = {};
  let report;
  let request;
  let failed = false;
  let checkedAt = 0;
  let visible = false;
  let timer;

  skillSelect.addEventListener('change', () => navigate('results', skillSelect.value, route));
  refresh.addEventListener('click', () => load());

  function describeSource() {
    if (request && !report) return 'Loading poll results…';
    const parts = [];
    if (failed) parts.push(report ? 'Refresh failed. Showing the last available data.' : 'Poll results could not be loaded.');
    if (report?.source === 'snapshot') parts.push('Public snapshot from ' + snapshotFormat.format(new Date(report.capturedAt)) + ' UTC.');
    if (report?.source === 'live') parts.push((failed ? 'Last successful check ' : 'Live results checked ') + timeFormat.format(new Date(checkedAt)) + '.');
    parts.push('Checks every 30 seconds while open.');
    return parts.join(' ');
  }

  function followUpGroup(title, scope, summary, keys, choices, eligible) {
    const counts = disclosedCounts(summary, keys);
    return element('div', {class: 'bench-group', 'data-outcome': summary?.state || 'unavailable'}, element('h4', {}, title),
      note(scope + (counts ? ' · ' + summary.n + ' follow-up answers' : ''), 'bench-scale-note'),
      counts ? distribution(choices.map(([, label]) => label), counts, title) : element('p', {class: 'bench-state'}, eligible === 0 ? 'No eligible respondents' : withheld(summary)));
  }

  function skillDetail(id) {
    const {area, skill} = skills.get(id);
    const data = report?.data.skills[id];
    const card = element('section', {class: 'bench-public bench-skill', 'aria-labelledby': 'result-skill-title'},
      element('div', {class: 'bench-heading'}, element('p', {class: 'eyebrow'}, area.title),
        element('a', {href: routeHash('results', '', route)}, 'All poll results →')),
      element('h3', {id: 'result-skill-title'}, skill.title));
    const use = useCell(data);
    if (use) {
      card.append(element('p', {class: 'bench-headline'}, element('strong', {}, percent.format(use.share)),
        ' reported using generative AI last time'),
      note(use.yes + ' of ' + use.n + ' responses · 95% Bayesian credible interval ' + use.interval),
      distribution(['Used AI', 'Did not use AI'], [use.yes, use.n - use.yes], 'Generative AI use on the last occasion'));
      if (data.notRecent?.state === 'available' && data.notRecent.n > 0) {
        const one = data.notRecent.n === 1;
        card.append(note(data.notRecent.n + (one ? ' other respondent has' : ' other respondents have') +
          ' not done this task in the past 3 months and ' + (one ? 'is' : 'are') + ' excluded from the share.'));
      }
    } else {
      const status = pendingCount(data) ? progress(data.n) :
        data?.state === 'empty' ? 'Waiting for the first Yes or No answer.' : withheld(data) + '.';
      card.append(element('p', {class: 'bench-state'}, status),
        note('The breakdown appears after ' + unfilteredThreshold + ' Yes or No answers. Other responses are counted separately.'));
    }
    if (use) {
      card.append(element('div', {class: 'bench-cards bench-compare'},
        followUpGroup('How the AI output held up', 'Among those who used AI', data.outcome, outcomeKeys, outcomeChoices, use.yes),
        followUpGroup('Main reason for not using AI', 'Among those who did not use AI', data.reason, reasonKeys, reasonChoices, use.n - use.yes)));
    }
    if (use) card.append(note('Each optional follow-up needs ' + unfilteredThreshold + ' answers of its own. The three-month window is relative to each vote. Results accumulate across visits.'));
    const own = ownAnswer(id);
    if (own) card.append(element('p', {class: 'bench-personal'}, element('strong', {}, 'Your selection in this tab · '), own));
    const actions = element('div', {class: 'bench-links'},
      element('a', {href: routeHash('map', id, route)}, 'Review the evidence →'));
    if (skill.pilot) actions.append(element('a', {href: routeHash('pilot', id, route)}, 'Try the pilot →'));
    card.append(element('aside', {class: 'bench-research'},
      element('h4', {}, 'Research on this task'),
      note(gradeLabel(skill.grade)),
      element('p', {}, skill.evidenceSummary),
      element('p', {}, element('strong', {}, 'Atlas recommendation. '), skill.verdict), actions));
    return card;
  }

  function mobileLabel(label) {
    return element('span', {class: 'bench-mobile-group', 'aria-hidden': 'true'}, label);
  }

  function overview() {
    const rows = [];
    const pending = [];
    let hasOutcomes = false;
    for (const area of areas) {
      for (const skill of area.skills) {
        const data = report?.data.skills[skill.id];
        const use = useCell(data);
        if (!use) {
          if (pendingCount(data)) {
            pending.push(element('li', {},
              element('a', {href: routeHash('results', skill.id, route), 'data-result-skill': skill.id}, skill.title),
              element('span', {}, progress(data.n))));
          }
          continue;
        }
        const outcome = disclosedCounts(data?.outcome, outcomeKeys);
        if (outcome) hasOutcomes = true;
        const reason = disclosedCounts(data?.reason, reasonKeys);
        let topReason = element('span', {class: 'bench-missing'}, use.yes === use.n ? 'All reported using AI' : withheld(data.reason));
        if (reason) {
          const n = reason.reduce((total, count) => total + count, 0);
          const top = Math.max(...reason);
          const leaders = reasonKeys.filter((key, index) => reason[index] === top).map(key => shortReasons[key]);
          topReason = element('span', {}, leaders.join(' / '),
            element('span', {class: 'bench-missing'}, ' · ' + top + ' of ' + n + (leaders.length > 1 ? ' each' : '') + ' (' + percent.format(top / n) + ')'));
        }
        rows.push(element('tr', {'data-id': skill.id},
          element('th', {scope: 'row'}, element('a', {href: routeHash('results', skill.id, route), 'data-result-skill': skill.id}, skill.title),
            element('small', {class: 'bench-area'}, area.title)),
          element('td', {}, mobileLabel('Used AI last time'), usePlot(use)),
          element('td', {}, mobileLabel('How it held up'), outcome ? stack(outcome, outcomeChoices.map(([, label]) => label)) :
            element('span', {class: 'bench-missing'}, use.yes === 0 ? 'No one reported using AI' : withheld(data.outcome))),
          element('td', {}, mobileLabel('Main reason for not using AI'), topReason)));
      }
    }
    const waiting = pending.length ? [element('section', {class: 'bench-public'},
      element('h3', {}, 'Waiting for more answers'),
      note('Each task needs ' + unfilteredThreshold + ' Yes or No answers. The three-month window is relative to each vote.'),
      element('ul', {class: 'bench-pending'}, ...pending))] : [];
    if (!rows.length && waiting.length) return waiting;
    if (!rows.length) {
      const empty = report.data.submissions?.state === 'empty';
      return [element('section', {class: 'bench-public bench-wait', 'aria-labelledby': 'result-overview-title'},
        element('h3', {id: 'result-overview-title'}, empty ? 'No poll responses yet' : 'No task has reached the reporting threshold yet'),
        note('A task’s results appear here after ' + unfilteredThreshold + ' Yes or No answers for that task. Each optional follow-up needs ' +
          unfilteredThreshold + ' answers of its own.'),
        note('Select a task above to check its status. You can see results without voting.'))];
    }
    const legend = element('div', {class: 'bench-legend', 'aria-hidden': 'true'}, element('span', {}, 'How the output held up'),
      ...outcomeChoices.map(([, label], index) => element('span', {}, element('i', {class: 'bench-band-' + (index + 1)}), label)));
    return [element('section', {class: 'bench-public', 'aria-labelledby': 'result-overview-title'},
      element('h3', {id: 'result-overview-title'}, 'Results for ' + rows.length + ' of ' + skills.size + ' tasks'),
      note('Dots show the share who used AI among all Yes and No answers since voting began, on a 0–100% scale. Lines show 95% Bayesian credible intervals for each task. Different volunteers may answer each question.'),
      note('Each measure needs ' + unfilteredThreshold + ' answers. Open a task to compare your answer with the poll and the research.'),
      ...(hasOutcomes ? [legend] : []),
      element('table', {class: 'bench-overview-table'},
        element('caption', {class: 'bench-sr-only'}, 'Quick-poll results by task'),
        element('thead', {}, element('tr', {}, element('th', {scope: 'col'}, 'Task'), element('th', {scope: 'col'}, 'Used AI last time'),
          element('th', {scope: 'col'}, 'How it held up'), element('th', {scope: 'col'}, 'Main reason for not using AI'))),
        element('tbody', {}, ...rows))), ...waiting];
  }

  function policyCard() {
    const policy = report?.data.policy;
    const counts = disclosedCounts(policy, policyKeys);
    return element('section', {class: 'bench-review'}, element('h3', {}, policyPrompt),
      counts ? distribution(policyChoices.map(([, label]) => label), counts, policyPrompt) : element('p', {class: 'bench-state'}, withheld(policy)),
      note((counts ? policy.n + ' answers. ' : '') + 'One optional answer per ballot. Multiple respondents may work for the same organization.'));
  }

  function render() {
    statusNote.textContent = describeSource();
    if (!report) {
      view.replaceChildren();
      return;
    }
    const submissions = report.data.submissions;
    const period = collectionPeriod(report.data.collectionPeriod);
    const cohort = submissions?.state === 'available' ? submissions.n + ' anonymous ballots' + (period ? ' · ' + period : '') + '. ' :
      pendingCount(submissions) ? submissions.n + (submissions.n === 1 ? ' anonymous ballot. ' : ' anonymous ballots. ') : '';
    const parts = route.skillId ? [skillDetail(route.skillId)] : overview();
    if (!route.skillId && report.data.policy && report.data.policy.state !== 'empty') parts.push(policyCard());
    parts.push(element('p', {class: 'bench-receipt'}, element('strong', {}, cohort),
      'Volunteers report their own experience. Results may reflect who chose to answer. They do not affect evidence grades. ',
      element('a', {href: routeHash('methods', 'survey', route)}, 'How the poll works →')));
    const focused = view.contains(document.activeElement) && document.activeElement.getAttribute('href');
    view.replaceChildren(...parts);
    if (focused) [...view.querySelectorAll('a')].find(a => a.getAttribute('href') === focused)?.focus({preventScroll: true});
  }

  function pause() {
    clearTimeout(timer);
    request?.abort();
    request = undefined;
    refresh.disabled = false;
  }

  async function load() {
    pause();
    if (!visible || document.hidden) return;
    const current = new AbortController();
    request = current;
    refresh.disabled = true;
    if (!report) statusNote.textContent = describeSource();
    let changed = false;
    try {
      const next = await fetchAtlasResults(api, current.signal);
      if (request !== current) return;
      failed = isOlderSnapshot(next, report, checkedAt);
      if (!failed) {
        changed = !report || JSON.stringify(report.data) !== JSON.stringify(next.data);
        report = next;
        checkedAt = Date.now();
        onReport(report);
      }
    } catch {
      if (request !== current) return;
      failed = true;
    }
    request = undefined;
    refresh.disabled = false;
    if (changed) render();
    else statusNote.textContent = describeSource();
    timer = setTimeout(load, pollRefreshInterval);
  }

  onPollSaved(() => {
    if (visible) load();
  });
  document.addEventListener('visibilitychange', () => {
    if (!visible) return;
    if (document.hidden) pause();
    else load();
  });

  function show(next) {
    const entering = !visible;
    visible = true;
    route = next;
    skillSelect.value = route.skillId || '';
    pollLink.href = routeHash('survey', route.skillId, route);
    pollLink.textContent = route.skillId ? 'Answer for this task' : 'Answer the quick poll';
    render();
    flushPendingPoll();
    if (entering) load();
  }

  function hide() {
    visible = false;
    pause();
  }

  function focusOverviewRow(id) {
    const link = view.querySelector('a[data-result-skill="' + id + '"]');
    if (!link) return false;
    link.focus({preventScroll: true});
    const heading = container.closest('.page-section').querySelector('.section-head');
    const offset = parseFloat(getComputedStyle(heading).scrollMarginTop);
    if (link.getBoundingClientRect().bottom - heading.getBoundingClientRect().top + offset < innerHeight - 12) {
      heading.scrollIntoView({block: 'start'});
    } else link.scrollIntoView({block: 'center'});
    return true;
  }

  return {show, hide, focusOverviewRow};
}
