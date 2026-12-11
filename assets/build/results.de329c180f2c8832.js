import { element } from './ui.1aadd3ce1eb65207.js';
import { routeHash } from './routes.4a822bbcc394e0ac.js';
import { fetchAtlasResults } from './survey-data.5e8a3e51096c4978.js';

const profileKeys = ['teamSize', 'companySize', 'hq'];
const comparisonKeys = {teamSize: 'compareTeamSize', companySize: 'compareCompanySize', hq: 'compareHq'};
const shortProfileNames = {teamSize: 'PA team size', companySize: 'Organization size', hq: 'Headquarters'};
const reviewLabels = {none: 'None', some: 'Some', all: 'All'};
const participationLabels = {eligible: 'Reported case counts', 'no-cases': 'No eligible cases', unsure: 'Unsure'};
const percent = new Intl.NumberFormat('en', {style: 'percent', maximumFractionDigits: 1});
const monthFormat = new Intl.DateTimeFormat('en', {month: 'short', year: 'numeric', timeZone: 'UTC'});
const timeFormat = new Intl.DateTimeFormat('en', {hour: 'numeric', minute: '2-digit', timeZoneName: 'short'});
const snapshotFormat = new Intl.DateTimeFormat('en', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'});
const refreshInterval = 30000;

function note(message, className = 'bench-note') {
  return element('p', {class: className}, message);
}

function collectionPeriod(period) {
  const month = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '')
    ? monthFormat.format(new Date(value + '-01T00:00:00Z')) : '';
  const first = month(period?.first);
  const last = month(period?.last);
  if (!first || !last) return '';
  return first === last ? first : first + ' – ' + last;
}

function validDistribution(counts, n, length) {
  return Array.isArray(counts) && counts.length === length && Number.isSafeInteger(n) && n > 0 &&
    counts.every(count => Number.isSafeInteger(count) && count >= 0) &&
    counts.reduce((total, count) => total + count, 0) === n;
}

function makeDistribution(labels, counts, n, scope, firstColumn) {
  const rows = labels.map((label, index) => {
    const share = counts[index] / n;
    const track = element('span', {class: 'bench-track', 'aria-hidden': 'true'},
      element('span', {class: 'bench-fill', style: 'width:' + share * 100 + '%'}));
    return element('tr', {}, element('th', {scope: 'row'}, label),
      element('td', {}, element('span', {class: 'bench-share'}, track, element('span', {}, percent.format(share)))),
      element('td', {class: 'bench-count'}, String(counts[index])));
  });
  return element('table', {class: 'bench-distribution'},
    element('caption', {class: 'bench-sr-only'}, scope),
    element('thead', {}, element('tr', {}, element('th', {scope: 'col'}, firstColumn),
      element('th', {scope: 'col'}, 'Share of responses'), element('th', {scope: 'col', class: 'bench-count'}, 'Count'))),
    element('tbody', {}, ...rows));
}

export function wilsonInterval(successes, n) {
  const z = 1.959963984540054;
  const p = successes / n;
  const denominator = 1 + z * z / n;
  const center = (p + z * z / (2 * n)) / denominator;
  const margin = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denominator;
  return [successes === 0 ? 0 : center - margin, successes === n ? 1 : center + margin];
}

export function medianBands(counts, n) {
  function at(rank) {
    let total = 0;
    return counts.findIndex(count => (total += count) >= rank);
  }
  // Invert the two-sided DKW bound on the empirical CDF at the median.
  const epsilon = Math.sqrt(Math.log(40) / (2 * n));
  return {
    middle: [at(Math.floor((n + 1) / 2)), at(Math.ceil((n + 1) / 2))],
    interval: [at(Math.max(1, Math.ceil(n * (0.5 - epsilon)))), at(Math.min(n, Math.ceil(n * (0.5 + epsilon))))]
  };
}

function useStatistics(counts, n, scale) {
  function share(label, successes) {
    const interval = wilsonInterval(successes, n).map(value => percent.format(value)).join(' – ');
    return element('div', {}, element('dt', {}, label), element('dd', {}, percent.format(successes / n)),
      element('dd', {class: 'bench-interval'}, successes + ' of ' + n + ' · 95% Wilson interval ' + interval));
  }
  const {middle, interval} = medianBands(counts, n);
  const bands = (indexes, separator) => indexes[0] === indexes[1] ? scale[indexes[0]] : indexes.map(i => scale[i]).join(separator);
  return element('dl', {class: 'bench-statistics'},
    share('Any use (>0% of cases)', n - counts[0]), share('Use in at least half of cases (≥50%)', counts[3] + counts[4]),
    element('div', {}, element('dt', {}, middle[0] === middle[1] ? 'Median frequency band' : 'Two middle frequency bands'),
      element('dd', {}, bands(middle, ' and ')), element('dd', {class: 'bench-interval'}, 'Conservative 95% median band interval · ' + bands(interval, ' through '))));
}

function disclosure(group, raw, keys) {
  const threshold = Math.max(Object.keys(group.filters).length ? 20 : 10, group.data?.threshold || 0);
  if (!group.data) return {state: group.error ? 'unavailable' : 'loading', threshold};
  if (raw?.state === 'empty' && raw.n === 0) return {state: 'empty', n: 0, threshold};
  if (raw?.state === 'suppressed' || (raw?.state === 'available' && raw.n > 0 && raw.n < threshold)) return {state: 'suppressed', threshold};
  if (raw?.state === 'available' && Number.isSafeInteger(raw.n) && raw.n >= threshold) {
    if (keys === null) return {state: 'available', n: raw.n, threshold};
    const counts = Array.isArray(keys) ? keys.map(key => raw.counts?.[key]) : raw.counts;
    if (validDistribution(counts, raw.n, keys?.length || 5)) return {state: 'available', n: raw.n, counts, threshold};
  }
  return {state: 'unavailable', threshold};
}

function sampleLabel(cell, noun) {
  if (cell.state === 'available' || cell.state === 'empty') return cell.n + ' ' + noun;
  if (cell.state === 'suppressed') return 'Fewer than ' + cell.threshold + ' ' + noun;
  return cell.state === 'loading' ? 'Loading…' : 'Unavailable';
}

function ownAnswer(answer, scale) {
  if (answer?.status === 'no-cases') return 'No eligible cases in the past four weeks';
  if (answer?.status === 'unsure') return 'Unsure of case counts';
  const {cases, assisted, review} = answer || {};
  if (!Number.isInteger(cases) || cases < 1 || cases > 5 || !Number.isInteger(assisted) || assisted < 0 || assisted > cases) return '';
  const band = assisted === 0 ? 0 : 4 * assisted < cases ? 1 : 2 * assisted < cases ? 2 : 4 * assisted < 3 * cases ? 3 : 4;
  const result = assisted + ' of ' + cases + (cases === 1 ? ' case' : ' cases') + ' used AI · ' + scale[band] + ' band';
  return assisted && Object.hasOwn(reviewLabels, review) ? result + ' · ' + review + ' outputs checked' : result;
}

export function createResults({container, areas, api, profiles, scale, getReceipt, navigate}) {
  const skills = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, skill])));
  const choices = Object.fromEntries(profileKeys.map(key => [key, new Map(profiles[key][1])]));
  const skillSelect = element('select', {id: 'result-skill', name: 'skill'}, element('option', {value: ''}, 'All skills'), ...areas.map(area =>
    element('optgroup', {label: area.title}, ...area.skills.map(skill => element('option', {value: skill.id}, skill.title)))));
  const rateLink = element('a', {class: 'button primary'});
  const overviewLink = element('a', {class: 'bench-overview-link'}, 'Results for all skills');

  const filterSelects = {};
  const filterFields = profileKeys.map(key => {
    const select = element('select', {name: key}, element('option', {value: ''}, 'All responses'),
      ...profiles[key][1].map(([value, title]) => element('option', {value}, title)));
    filterSelects[key] = select;
    return element('label', {}, profiles[key][0], select);
  });
  const dimensionSelect = element('select', {name: 'comparisonDimension'},
    ...profileKeys.map(key => element('option', {value: key}, profiles[key][0])));
  const secondLabel = element('span', {});
  const compareSelect = element('select', {name: 'compareTeamSize', 'aria-describedby': 'bench-compare-help'});
  const compareHelp = element('p', {class: 'bench-note', id: 'bench-compare-help'});
  const clearFilters = element('button', {class: 'bench-text-control', type: 'button'}, 'Clear filters');
  const filterScope = element('span', {class: 'bench-filter-scope'});
  const filterPanel = element('details', {class: 'bench-filters', id: 'results-filters'},
    element('summary', {}, 'Filter and compare responses', filterScope),
    element('div', {class: 'bench-fields'}, ...filterFields,
      element('label', {}, 'Compare groups by', dimensionSelect),
      element('label', {}, secondLabel, compareSelect)),
    element('div', {class: 'bench-filter-foot'}, compareHelp, clearFilters));

  const status = element('span', {id: 'live-status', class: 'bench-note'});
  const announcement = element('span', {class: 'bench-sr-only', role: 'status', 'aria-atomic': 'true'});
  const refreshButton = element('button', {type: 'button', class: 'button secondary', id: 'refresh'}, 'Refresh');
  const chartTitle = element('h3', {id: 'bench-public-title'});
  const explanation = note('');
  const groupSources = element('div', {class: 'bench-sources'});
  const cards = element('div', {id: 'result-view'});
  const participationCards = element('div', {class: 'bench-cards'});
  const reviewCards = element('div', {class: 'bench-cards'});
  const receiptMessage = element('p', {class: 'bench-receipt-message'});
  const receiptTitle = element('summary', {});
  const receiptList = element('div', {});
  const receiptDetails = element('details', {}, receiptTitle, receiptList);
  const receiptBox = element('section', {class: 'bench-receipt', 'aria-label': 'Your latest response', hidden: ''},
    element('strong', {}, 'Your latest response'), receiptMessage, receiptDetails);

  const publicPanel = element('section', {class: 'bench-public', 'aria-labelledby': 'bench-public-title'},
    element('div', {class: 'bench-heading'}, chartTitle,
      element('div', {class: 'bench-refresh'}, element('div', {class: 'bench-timing'}, status,
        element('small', {}, 'Refreshes every 30 seconds while this view is visible.')), refreshButton)),
    note('The Atlas invites visitors to take this survey. Each eligible response describes one person’s last one to five completed cases in the previous four weeks. Several people may describe the same workplace.'),
    groupSources, explanation, cards);
  const participationPanel = element('details', {class: 'bench-review'},
    element('summary', {}, 'Who answered this skill?'),
    note('This distribution includes everyone who answered the skill. Only responses with case counts enter the frequency chart. A skipped item contributes to neither count.'), participationCards);
  const reviewPanel = element('details', {class: 'bench-review'},
    element('summary', {}, 'Human review for this skill'),
    note('Among those who reported AI-assisted cases for this skill and answered the optional follow-up, how many of their AI-assisted outputs did a person check before use?'), reviewCards);
  const intervalNote = element('details', {class: 'bench-review'},
    element('summary', {}, 'How to read the intervals'),
    note('The two shares have 95% Wilson score intervals. The median interval inverts a 95% distribution-free band for the empirical cumulative distribution (the Dvoretzky–Kiefer–Wolfowitz bound). These intervals describe variation under an independent-response model. Self-selection and shared workplaces limit generalization. Time savings, errors and output quality were outside the questionnaire.'));
  container.classList.add('atlas-results');
  container.replaceChildren(element('div', {class: 'bench-toolbar'}, element('label', {}, 'Skill', skillSelect),
    element('div', {class: 'bench-links'}, rateLink, overviewLink)), receiptBox, filterPanel, publicPanel, participationPanel, reviewPanel, intervalNote, announcement);

  let visible = false;
  let context = {};
  let skillId = '';
  let filters = {};
  let comparisonDimension = 'teamSize';
  let comparisonValue = '';
  let dimensionChosen = false;
  let groups = [];
  let receipt = null;
  let request;
  let timer;
  let summarySignature;
  let receiptSignature;
  const receiptCounts = new Map();
  const overviewLinks = new Map();

  function routeOptions(nextFilters = filters, comparison = comparisonValue) {
    const options = {...context, filters: nextFilters, compareTeamSize: '', compareCompanySize: '', compareHq: ''};
    if (comparison) options[comparisonKeys[comparisonDimension]] = comparison;
    return options;
  }

  function followLink(event, page, id) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(page, id, routeOptions());
  }

  function groupName(group) {
    const key = comparisonValue ? comparisonDimension : profileKeys.find(name => group.filters[name]);
    if (!key) return 'All responses';
    return shortProfileNames[key] + ' · ' + choices[key].get(group.filters[key]);
  }

  function summarizeScope() {
    const labels = profileKeys.filter(key => filters[key]).map(key => {
      const base = choices[key].get(filters[key]);
      return key === comparisonDimension && comparisonValue ? base + ' vs ' + choices[key].get(comparisonValue) : base;
    });
    return labels.join(' · ') || 'All responses';
  }

  function syncControls() {
    skillSelect.value = skillId;
    rateLink.href = routeHash('survey', skillId, routeOptions());
    overviewLink.href = routeHash('results', '', routeOptions());
    overviewLink.hidden = !skillId;
    rateLink.textContent = skillId ? 'Answer survey for this skill' : 'Take the survey';
    chartTitle.textContent = skillId ? skills.get(skillId).title : 'AI use across skills';
    explanation.textContent = skillId ? 'Each row shows the share of eligible responses in one frequency band. The two summary shares have 95% Wilson intervals for these volunteers.' :
      'Bars show the distribution of eligible responses. Rows are sorted by the share reporting any use' + (comparisonValue ? ' in the first group' : '') + '. Unpublished skills follow alphabetically. Different volunteers may answer each skill.';
    participationPanel.hidden = reviewPanel.hidden = intervalNote.hidden = !skillId;
    for (const key of profileKeys) filterSelects[key].value = filters[key] || '';
    dimensionSelect.value = comparisonDimension;
    secondLabel.textContent = 'Second group · ' + shortProfileNames[comparisonDimension];
    compareSelect.name = comparisonKeys[comparisonDimension];
    compareSelect.replaceChildren(element('option', {value: ''}, 'No comparison'), ...profiles[comparisonDimension][1]
      .filter(([value]) => value !== filters[comparisonDimension]).map(([value, label]) => element('option', {value}, label)));
    compareSelect.disabled = !filters[comparisonDimension];
    compareSelect.value = comparisonValue;
    compareHelp.textContent = (compareSelect.disabled ? 'Choose a value for ' + profiles[comparisonDimension][0] + ' above to enable a comparison.' : 'The other selected filters apply to both groups.') +
      ' Each filtered distribution needs 20 responses.';
    filterScope.textContent = summarizeScope();
    clearFilters.hidden = !Object.keys(filters).length;
  }

  function renderReceipt() {
    const signature = JSON.stringify([receipt, skillId, routeOptions()]);
    if (signature !== receiptSignature) {
      receiptSignature = signature;
      receiptCounts.clear();
      const submitted = Array.from(skills.values()).filter(skill => receipt?.version === 3 && ownAnswer(receipt.ratings?.[skill.id], scale));
      receiptBox.hidden = !submitted.length;
      if (!submitted.length) return;
      const selected = ownAnswer(receipt.ratings?.[skillId], scale);
      receiptMessage.textContent = skillId ? (selected || 'You skipped this skill.') : 'Your private copy is available in this tab.';
      receiptTitle.textContent = 'Your answers for ' + submitted.length + (submitted.length === 1 ? ' skill' : ' skills');
      const attributes = {class: 'bench-receipt-list'};
      if (submitted.length > 3) Object.assign(attributes, {class: 'bench-receipt-list bench-long-list', tabindex: '0', 'aria-label': 'Your submitted answers'});
      const list = element('ul', attributes, ...submitted.map(skill => {
        const link = element('a', {href: routeHash('results', skill.id, routeOptions())}, skill.title);
        link.addEventListener('click', event => followLink(event, 'results', skill.id));
        const countLabel = element('span', {class: 'bench-receipt-counts'});
        receiptCounts.set(skill.id, countLabel);
        return element('li', {}, link, element('strong', {}, ownAnswer(receipt.ratings[skill.id], scale)), countLabel);
      }));
      receiptList.replaceChildren(list, note('Choose a skill to see its public distribution. Comparison counts include only people who reported case counts.'));
    }
    for (const [id, label] of receiptCounts) {
      const summaries = groups.map(group => groupName(group) + ' · ' + sampleLabel(disclosure(group, group.data?.skills?.[id]), 'eligible responses'));
      const text = summaries.join(' / ');
      if (label.textContent !== text) label.textContent = text;
    }
  }

  function sourceCard(group) {
    const box = element('div', {class: 'bench-source'}, element('strong', {}, groupName(group)));
    const primary = comparisonValue ? comparisonDimension : profileKeys.find(key => group.filters[key]);
    const shared = profileKeys.filter(key => key !== primary && group.filters[key]).map(key => shortProfileNames[key] + ' · ' + choices[key].get(group.filters[key]));
    if (shared.length) box.append(note(shared.join(' / '), 'bench-source-total'));
    if (group.data) {
      const total = disclosure(group, group.data.submissions, null);
      const period = total.state === 'available' ? collectionPeriod(group.data.collectionPeriod) : '';
      box.append(note(sampleLabel(total, 'survey submissions') + (period ? ' · Collected ' + period : ''), 'bench-source-total'));
      if (group.source === 'snapshot') {
        box.append(note('Live totals could not be reached. Showing the unfiltered snapshot captured ' + snapshotFormat.format(new Date(group.capturedAt)) + ' UTC.', 'bench-source-status'));
      } else if (group.error) {
        box.append(note('Refresh failed. Showing live data last checked at ' + timeFormat.format(group.checked) + '.', 'bench-source-status'));
      }
    } else {
      const failure = Object.keys(group.filters).length ? 'Live totals could not be reached.' : 'Live totals and the nightly snapshot are unavailable.';
      box.append(note(group.error ? failure : 'Loading survey totals…', 'bench-source-total'));
    }
    if (group.error && Object.keys(group.filters).length) {
      box.append(element('div', {class: 'bench-source-links'},
        element('a', {href: routeHash('results', skillId, routeOptions({}, ''))}, 'View unfiltered results'),
        element('a', {href: './results-snapshot.json', download: ''}, 'Download unfiltered snapshot (JSON)')));
    }
    return box;
  }

  function detailCard(group, section) {
    const item = group.data?.skills?.[skillId];
    const labels = section === 'review' ? reviewLabels : participationLabels;
    const frequency = section === 'use';
    const raw = frequency ? item : item?.[section];
    const cell = disclosure(group, raw, frequency ? undefined : Object.keys(labels));
    const title = groupName(group);
    const base = section === 'participation' && cell.state === 'suppressed' ? 'Answer-status counts withheld' :
      sampleLabel(cell, frequency ? 'eligible responses' : 'answers');
    const card = element('article', {class: 'bench-group', 'aria-label': title, 'data-outcome': cell.state},
      element('h4', {}, title), element('strong', {class: 'bench-n'}, base));
    if (cell.state !== 'available') {
      let message;
      if (cell.state === 'empty') {
        message = frequency ? 'No one in this group has reported case counts for this skill yet.' :
          section === 'review' ? 'No answers to the optional review question for this skill.' : 'No answers for this skill in this group yet.';
      } else if (cell.state === 'suppressed') {
        message = section === 'participation' ? 'Answer-status counts are withheld when a distribution would reveal a small group.' :
          'This distribution needs at least ' + cell.threshold + (frequency ? ' eligible responses.' : ' answers to the optional review question.');
      } else if (cell.state === 'unavailable') {
        message = 'This distribution is unavailable. Use Refresh to try again.';
      }
      if (message) card.append(note(message, 'bench-state'));
      return card;
    }
    const rows = frequency ? scale : Object.values(labels);
    card.append(makeDistribution(rows, cell.counts, cell.n, skills.get(skillId).title + ' · ' + title,
      frequency ? 'Share of own cases using AI' : section === 'review' ? 'Outputs checked' : 'Answer'));
    if (frequency) card.append(useStatistics(cell.counts, cell.n, scale));
    return card;
  }

  function overviewCell(cell, group) {
    const box = element('td', {'data-outcome': cell.state},
      element('span', {class: 'bench-mobile-group', 'aria-hidden': 'true'}, groupName(group)));
    if (cell.state !== 'available') {
      box.append(element('span', {class: 'bench-missing'}, sampleLabel(cell, 'eligible responses')));
      return box;
    }
    const descriptions = scale.map((label, index) => label + ' of own cases, ' + cell.counts[index] + ' responses (' + percent.format(cell.counts[index] / cell.n) + ')');
    const stack = element('div', {class: 'bench-stack', role: 'img', 'aria-label': descriptions.join('. ')},
      ...cell.counts.map((count, index) => element('span', {'aria-hidden': 'true', class: 'bench-band-' + index,
        style: 'width:' + count * 100 / cell.n + '%', title: descriptions[index]})));
    box.append(stack, element('span', {class: 'bench-stack-label'},
      element('strong', {}, percent.format((cell.n - cell.counts[0]) / cell.n) + ' any use'), ' · n = ' + cell.n));
    return box;
  }

  function renderOverview() {
    overviewLinks.clear();
    const rows = Array.from(skills.values()).map(skill => {
      const cells = groups.map(group => disclosure(group, group.data?.skills?.[skill.id]));
      const first = cells[0];
      const anyUse = first.state === 'available' ? (first.n - first.counts[0]) / first.n : -1;
      return {skill, cells, anyUse};
    });
    rows.sort((a, b) => b.anyUse - a.anyUse || a.skill.title.localeCompare(b.skill.title, 'en'));
    const legend = element('div', {class: 'bench-legend', 'aria-label': 'Frequency bands'},
      element('strong', {}, 'Share of own cases using AI'),
      ...scale.map((label, index) => element('span', {}, element('i', {class: 'bench-band-' + index, 'aria-hidden': 'true'}), label)));
    const headers = groups.map(group => element('th', {scope: 'col'}, groupName(group)));
    const table = element('table', {class: 'bench-overview-table'},
      element('caption', {class: 'bench-sr-only'}, 'Distribution and eligible responses by skill. Each segment is a frequency band.'),
      element('thead', {}, element('tr', {}, element('th', {scope: 'col'}, 'Skill'), ...headers)),
      element('tbody', {}, ...rows.map(({skill, cells}) => {
        const link = element('a', {href: routeHash('results', skill.id, routeOptions()), 'data-result-skill': skill.id}, skill.title);
        overviewLinks.set(skill.id, link);
        link.addEventListener('click', event => followLink(event, 'results', skill.id));
        return element('tr', {}, element('th', {scope: 'row'}, link), ...cells.map((cell, index) => overviewCell(cell, groups[index])));
      })));
    return element('div', {class: groups.length === 2 ? 'bench-overview bench-overview-compare' : 'bench-overview'}, legend, table);
  }

  function focusOverviewRow(id) {
    const link = overviewLinks.get(id);
    if (!visible || skillId || !link || !cards.contains(link)) return false;
    link.focus({preventScroll: true});
    link.scrollIntoView({block: 'center', inline: 'nearest'});
    return true;
  }

  function renderGroups() {
    renderReceipt();
    const signature = JSON.stringify([routeHash('results', skillId, routeOptions()), groups.map(group => [group.key, group.error, group.source, group.capturedAt, group.data])]);
    if (signature === summarySignature) return;
    summarySignature = signature;
    const focused = cards.contains(document.activeElement) && document.activeElement.dataset.resultSkill ? document.activeElement : null;
    const previousPosition = focused?.getBoundingClientRect();
    const viewport = container.ownerDocument.defaultView;
    const headerBottom = focused ? Math.max(document.querySelector('.top')?.getBoundingClientRect().bottom || 0,
      document.getElementById('return-nav')?.getBoundingClientRect().bottom || 0) : 0;
    const wasOnScreen = previousPosition && previousPosition.top >= headerBottom && previousPosition.bottom <= viewport.innerHeight;
    groupSources.replaceChildren(...groups.map(sourceCard));
    groupSources.classList.toggle('bench-compare', groups.length === 2);
    cards.className = skillId ? 'bench-cards' : '';
    for (const section of [cards, reviewCards, participationCards]) section.classList.toggle('bench-compare', groups.length === 2);
    if (!skillId) {
      cards.replaceChildren(renderOverview());
      if (focused) {
        const retained = overviewLinks.get(focused.dataset.resultSkill);
        retained?.focus({preventScroll: true});
        if (retained && wasOnScreen) {
          const shift = retained.getBoundingClientRect().top - previousPosition.top;
          if (Math.abs(shift) > 1) viewport.scrollBy(0, shift);
        }
      }
      return;
    }
    cards.replaceChildren(...groups.map(group => detailCard(group, 'use')));
    reviewCards.replaceChildren(...groups.map(group => detailCard(group, 'review')));
    participationCards.replaceChildren(...groups.map(group => detailCard(group, 'participation')));
  }

  function cancelRequest() {
    clearTimeout(timer);
    const previous = request;
    request = undefined;
    previous?.abort();
    refreshButton.disabled = false;
  }

  async function refresh(foreground) {
    if (!visible || document.hidden || (request && !foreground)) return;
    cancelRequest();
    const current = new AbortController();
    request = current;
    const timeout = setTimeout(() => current.abort(), 30000);
    refreshButton.disabled = true;
    if (foreground) status.textContent = 'Checking responses…';
    const hadError = groups.some(group => group.error);
    await Promise.all(groups.map(async group => {
      try {
        const {data, source, capturedAt} = await fetchAtlasResults(api, group.filters, current.signal);
        const filtered = Object.keys(group.filters).length > 0;
        if (data?.version !== 3 || !data.skills || !data.submissions || data.threshold !== (filtered ? 20 : 10)) throw new Error('Unexpected survey data');
        if (source !== 'live' && (source !== 'snapshot' || filtered || !Number.isFinite(Date.parse(capturedAt)))) throw new Error('Unexpected data source');
        if (request !== current) return;
        if (current.signal.aborted) throw new Error('Request expired');
        group.data = data;
        group.source = source;
        group.capturedAt = capturedAt;
        group.error = false;
        group.checked = new Date();
      } catch {
        if (request !== current) return;
        group.error = true;
      }
      renderGroups();
    }));
    clearTimeout(timeout);
    if (request !== current) return;
    request = undefined;
    refreshButton.disabled = false;
    const failures = groups.filter(group => group.error).length;
    const cached = groups.some(group => group.source === 'snapshot');
    status.textContent = failures ? (failures === groups.length ? 'Refresh failed' : 'One group could not be refreshed') :
      (cached ? 'Nightly snapshot · checked ' : 'Live · last checked ') + timeFormat.format(new Date());
    if (foreground || !!failures !== hadError) announcement.textContent = status.textContent;
    timer = setTimeout(() => refresh(false), refreshInterval);
  }

  function show(route = {}) {
    context = route;
    const {skillId: requestedSkill, filters: requestedFilters = {}} = route;
    const wasVisible = visible;
    visible = true;
    skillId = skills.has(requestedSkill) ? requestedSkill : '';
    filters = Object.fromEntries(profileKeys.filter(key => choices[key].has(requestedFilters?.[key])).map(key => [key, requestedFilters[key]]));
    const axis = profileKeys.find(key => filters[key] && choices[key].has(route[comparisonKeys[key]]) && route[comparisonKeys[key]] !== filters[key]);
    if (axis) comparisonDimension = axis;
    else if (!wasVisible || (!dimensionChosen && !filters[comparisonDimension])) comparisonDimension = profileKeys.find(key => filters[key]) || 'teamSize';
    comparisonValue = axis ? route[comparisonKeys[axis]] : '';
    const latest = getReceipt();
    const confirmed = latest?.version === 3 ? latest : null;
    const newReceipt = confirmed !== receipt;
    if (!wasVisible || newReceipt) {
      cancelRequest();
      groups = [];
      summarySignature = undefined;
    }
    receipt = confirmed;
    if (newReceipt && receipt) receiptDetails.open = true;
    syncControls();
    const requestedGroups = [filters];
    if (comparisonValue) requestedGroups.push({...filters, [comparisonDimension]: comparisonValue});
    const next = requestedGroups.map(selection => {
      const key = new URLSearchParams(selection).toString();
      return groups.find(group => group.key === key) || {key, filters: selection};
    });
    const changed = next.length !== groups.length || next.some((group, index) => group !== groups[index]);
    groups = next;
    renderGroups();
    if (changed || !wasVisible) refresh(true);
  }

  function hide() {
    visible = false;
    dimensionChosen = false;
    cancelRequest();
  }

  rateLink.addEventListener('click', event => followLink(event, 'survey', skillId));
  overviewLink.addEventListener('click', event => followLink(event, 'results', ''));
  skillSelect.addEventListener('change', () => navigate('results', skillSelect.value, routeOptions()));
  filterPanel.addEventListener('change', event => {
    if (event.target === dimensionSelect) {
      const hadComparison = !!comparisonValue;
      comparisonDimension = dimensionSelect.value;
      comparisonValue = '';
      dimensionChosen = true;
      syncControls();
      if (hadComparison) navigate('results', skillId, routeOptions(filters, ''));
      return;
    }
    const next = Object.fromEntries(profileKeys.filter(key => filterSelects[key].value).map(key => [key, filterSelects[key].value]));
    const second = next[comparisonDimension] && compareSelect.value !== next[comparisonDimension] ? compareSelect.value : '';
    navigate('results', skillId, routeOptions(next, second));
  });
  clearFilters.addEventListener('click', () => {
    dimensionChosen = false;
    navigate('results', skillId, routeOptions({}, ''));
  });
  refreshButton.addEventListener('click', () => refresh(true));
  document.addEventListener('visibilitychange', () => {
    if (!visible) return;
    if (document.hidden) cancelRequest();
    else refresh(true);
  });
  return {show, hide, focusOverviewRow};
}
