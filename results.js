import { element } from './ui.js';
import { routeHash } from './routes.js';

const profileKeys = ['teamSize', 'companySize', 'hq'];
const reviewLabels = {none: 'None', some: 'Some', all: 'All'};
const percent = new Intl.NumberFormat('en', {style: 'percent', maximumFractionDigits: 1});
const monthFormat = new Intl.DateTimeFormat('en', {month: 'short', year: 'numeric', timeZone: 'UTC'});
const timeFormat = new Intl.DateTimeFormat('en', {hour: 'numeric', minute: '2-digit', timeZoneName: 'short'});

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

function middleAndMean(counts, n, scale) {
  function categoryAt(position) {
    let total = 0;
    return counts.findIndex(count => (total += count) >= position);
  }
  const lower = categoryAt(Math.floor((n + 1) / 2));
  const upper = categoryAt(Math.ceil((n + 1) / 2));
  const mean = counts.reduce((total, count, index) => total + count * (index + 1), 0) / n;
  const pair = lower !== upper;
  return element('dl', {class: 'bench-statistics'},
    element('div', {}, element('dt', {}, pair ? 'Middle two ratings' : 'Middle rating'),
      element('dd', {}, pair ? scale[lower] + ' and ' + scale[upper] : scale[lower])),
    element('div', {}, element('dt', {}, 'Mean category score (1–5)'), element('dd', {}, mean.toFixed(1))));
}

export function createResults({container, areas, api, profiles, scale, getReceipt, navigate}) {
  const skills = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, skill])));
  const choices = Object.fromEntries(profileKeys.map(key => [key, new Map(profiles[key][1])]));
  const firstSkill = skills.keys().next().value;
  const skillSelect = element('select', {id: 'result-skill', name: 'skill'}, ...areas.map(area =>
    element('optgroup', {label: area.title}, ...area.skills.map(skill => element('option', {value: skill.id}, skill.title)))));
  const rateLink = element('a', {class: 'button primary'}, 'Rate this skill');
  const evidenceLink = element('a', {class: 'button secondary'}, 'View skill evidence');

  const filterSelects = {};
  const filterFields = profileKeys.map(key => {
    const select = element('select', {name: key}, element('option', {value: ''}, 'All responses'),
      ...profiles[key][1].map(([value, title]) => element('option', {value}, title)));
    filterSelects[key] = select;
    return element('label', {}, profiles[key][0], select);
  });
  const compareSelect = element('select', {name: 'compareTeamSize', 'aria-describedby': 'bench-compare-help'});
  const clearFilters = element('button', {class: 'bench-text-control', type: 'button'}, 'Clear filters');
  const filterScope = element('span', {class: 'bench-filter-scope'});
  const filterPanel = element('details', {class: 'bench-filters', id: 'results-filters'},
    element('summary', {}, 'Filter and compare responses', filterScope),
    element('div', {class: 'bench-fields'}, ...filterFields,
      element('label', {}, 'Compare with another team size', compareSelect)),
    element('div', {class: 'bench-filter-foot'}, element('p', {class: 'bench-note', id: 'bench-compare-help'},
      'Choose a team size to compare two groups. Organization size and headquarters apply to both. Filtered distributions require five ratings per skill.'), clearFilters));

  const status = element('span', {id: 'live-status', class: 'bench-note'});
  const announcement = element('span', {class: 'bench-sr-only', role: 'status', 'aria-atomic': 'true'});
  const refreshButton = element('button', {type: 'button', class: 'button secondary', id: 'refresh'}, 'Refresh');
  const cards = element('div', {id: 'result-view', class: 'bench-cards'});
  const reviewCards = element('div', {class: 'bench-cards'});
  const receiptMessage = element('p', {class: 'bench-receipt-message'});
  const receiptTitle = element('summary', {});
  const receiptList = element('div', {});
  const receiptDetails = element('details', {}, receiptTitle, receiptList);
  const receiptBox = element('section', {class: 'bench-receipt', 'aria-label': 'Your latest response', hidden: ''},
    element('strong', {}, 'Your latest response'), receiptMessage, receiptDetails);

  const publicPanel = element('section', {class: 'bench-public', 'aria-labelledby': 'bench-public-title'},
    element('div', {class: 'bench-heading'}, element('h3', {id: 'bench-public-title'}, 'Community ratings'),
      element('div', {class: 'bench-refresh'}, status, refreshButton)),
    note('Bars show the share of volunteers who chose each frequency range. Several people can describe the same team.'),
    cards);
  const reviewPanel = element('details', {class: 'bench-review'},
    element('summary', {}, 'Human review of AI-assisted outputs'),
    note('Respondents who used generative AI could report how many outputs a person checked before use. Each submission contributes one optional answer across the skills rated.'), reviewCards);
  container.classList.add('atlas-results');
  container.replaceChildren(element('div', {class: 'bench-toolbar'}, element('label', {}, 'Skill', skillSelect),
    element('div', {class: 'bench-links'}, rateLink, evidenceLink)), receiptBox, filterPanel, publicPanel, reviewPanel, announcement);

  let visible = false;
  let skillId = firstSkill;
  let filters = {};
  let compareTeamSize = '';
  let groups = [];
  let receipt = null;
  let request;
  let timer;
  let summarySignature;
  let receiptSignature;
  const receiptCounts = new Map();

  function routeOptions() { return {filters, compareTeamSize}; }

  function followLink(event, page, id) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(page, id, routeOptions());
  }

  function groupName(group) {
    if (group.filters.teamSize) return choices.teamSize.get(group.filters.teamSize) + ' on the PA team';
    return Object.keys(group.filters).length ? 'All team sizes' : 'All responses';
  }

  function summarizeScope() {
    const labels = [];
    if (filters.teamSize) {
      let size = choices.teamSize.get(filters.teamSize);
      if (compareTeamSize) size += ' vs ' + choices.teamSize.get(compareTeamSize);
      labels.push(size);
    }
    if (filters.companySize) labels.push(choices.companySize.get(filters.companySize));
    if (filters.hq) labels.push(choices.hq.get(filters.hq));
    return labels.join(' · ') || 'All responses';
  }

  function syncControls() {
    skillSelect.value = skillId;
    rateLink.href = routeHash('survey', skillId, routeOptions());
    evidenceLink.href = routeHash('map', skillId, routeOptions());
    for (const key of profileKeys) filterSelects[key].value = filters[key] || '';
    compareSelect.replaceChildren(element('option', {value: ''}, 'No comparison'), ...profiles.teamSize[1]
      .filter(([value]) => value !== filters.teamSize).map(([value, label]) => element('option', {value}, label)));
    compareSelect.disabled = !filters.teamSize;
    compareSelect.value = compareTeamSize;
    filterScope.textContent = summarizeScope();
    clearFilters.hidden = !Object.keys(filters).length;
  }

  function renderReceipt() {
    const signature = JSON.stringify([receipt, skillId, routeOptions()]);
    if (signature !== receiptSignature) {
      receiptSignature = signature;
      receiptCounts.clear();
      const submitted = Array.from(skills.values()).filter(skill => Number.isInteger(receipt?.ratings?.[skill.id]) &&
        receipt.ratings[skill.id] >= 1 && receipt.ratings[skill.id] <= scale.length);
      receiptBox.hidden = !submitted.length;
      if (!submitted.length) return;
      const own = receipt.ratings[skillId];
      receiptMessage.textContent = scale[own - 1] ? 'You selected ' + scale[own - 1] + ' for ' + skills.get(skillId).title + '.' :
        'Your latest submission did not include this skill.';
      receiptTitle.textContent = 'Your ' + submitted.length + ' submitted ' + (submitted.length === 1 ? 'rating' : 'ratings');
      const attributes = {class: 'bench-receipt-list'};
      if (submitted.length > 3) Object.assign(attributes, {class: 'bench-receipt-list bench-long-list', tabindex: '0', 'aria-label': 'Your submitted ratings and comparison groups'});
      const list = element('ul', attributes, ...submitted.map(skill => {
        const link = element('a', {href: routeHash('results', skill.id, routeOptions())}, skill.title);
        link.addEventListener('click', event => followLink(event, 'results', skill.id));
        const counts = element('span', {class: 'bench-receipt-counts'});
        receiptCounts.set(skill.id, counts);
        return element('li', {}, link, element('strong', {}, scale[receipt.ratings[skill.id] - 1]), counts);
      }));
      const review = Object.hasOwn(reviewLabels, receipt.review) ? [note('Human review before use across your workflows · ' + reviewLabels[receipt.review])] : [];
      receiptList.replaceChildren(list, ...review, note('This copy is available in this tab. Choose a skill to see its distribution.'));
    }
    for (const [id, label] of receiptCounts) {
      const summaries = groups.map(group => {
        const cell = group.data?.skills?.[id];
        let value = 'Loading';
        if (cell?.state === 'empty') value = '0 ratings';
        else if (cell?.state === 'suppressed' || (cell?.state === 'available' && cell.n > 0 && cell.n < group.data.threshold)) value = 'Fewer than ' + group.data.threshold + ' ratings';
        else if (cell?.state === 'available' && validDistribution(cell.counts, cell.n, scale.length)) value = cell.n + (cell.n === 1 ? ' rating' : ' ratings');
        else if (group.data || group.error) value = 'Unavailable';
        if (group.error && group.data) value += ' (last successful check)';
        return groupName(group) + ' · ' + value;
      });
      const text = summaries.join(' / ');
      if (label.textContent !== text) label.textContent = text;
    }
  }

  function groupCard(group, forReview) {
    const title = groupName(group);
    const cell = forReview ? group.data?.review : group.data?.skills?.[skillId];
    const cohort = element('article', {class: 'bench-group', 'aria-label': title}, element('h4', {}, title));
    if (!group.data) {
      cohort.append(note(group.error ? 'Results unavailable. Use Refresh to try again.' : 'Loading responses…', 'bench-state'));
      return cohort;
    }
    if (group.error) cohort.append(note('Refresh failed. Showing the data last checked at ' + timeFormat.format(group.checked) + '.', 'bench-warning'));
    const threshold = forReview ? 5 : group.data.threshold;
    const ownRating = receipt?.ratings?.[skillId];
    const inOwnGroup = !!scale[ownRating - 1] && profileKeys.every(key => !group.filters[key] || receipt?.[key] === group.filters[key]);
    if (cell?.state === 'empty') {
      cohort.append(element('strong', {class: 'bench-n'}, forReview ? '0 answers' : '0 ratings'),
        note(forReview ? 'No one in this group has answered the human-review question yet.' : 'No ratings yet for this skill in this group.', 'bench-state'));
      if (!forReview && inOwnGroup) cohort.append(note('Your latest rating matches these filters. It has not appeared in the live totals yet.'));
    } else if (cell?.state === 'suppressed' || (cell?.state === 'available' && cell.n > 0 && cell.n < threshold)) {
      cohort.append(element('strong', {class: 'bench-n'}, 'Fewer than ' + threshold + (forReview ? ' answers' : ' ratings')),
        note('At least ' + threshold + (forReview ? ' people must answer the optional question' : ' ratings for this skill are needed') + ' to display this group’s distribution.', 'bench-state'));
      if (!forReview && inOwnGroup) cohort.append(note('Your latest rating matches this group.'));
    } else {
      const labels = forReview ? Object.values(reviewLabels) : scale;
      const counts = forReview ? Object.keys(reviewLabels).map(key => cell?.counts?.[key]) : cell?.counts;
      if (cell?.state !== 'available' || !validDistribution(counts, cell.n, labels.length)) {
        cohort.append(note('Results unavailable for this selection. Use Refresh to try again.', 'bench-state'));
      } else {
        const n = cell.n;
        const unit = forReview ? ['answer', 'answers'] : ['rating', 'ratings'];
        cohort.append(element('strong', {class: 'bench-n'}, n + ' ' + unit[n === 1 ? 0 : 1]));
        let personal = '';
        if (!forReview) {
          if (inOwnGroup && counts[ownRating - 1] > 0) {
            personal = n === 1 ? 'This is your rating. No other responses for this skill are available in this group.' :
              'Includes your latest rating and ' + (n - 1) + ' other ' + (n === 2 ? 'response.' : 'responses.');
          } else if (inOwnGroup) {
            personal = 'Your latest rating matches this group and has not appeared in these counts yet.';
          } else if (n === 1) {
            personal = receipt ? 'The only rating is from a different submission. Your latest response is outside this comparison.' :
              'One response is available for this skill. More responses are needed for a peer comparison.';
          } else if (groups.length === 2 && scale[ownRating - 1]) {
            personal = 'Your latest rating for this skill falls outside this group.';
          }
        }
        if (personal && groups.length === 1) cohort.append(note(personal, 'bench-personal'));
        cohort.append(makeDistribution(labels, counts, n, (forReview ? 'Human review of outputs' : skills.get(skillId).title) + ' · ' + title,
          forReview ? 'Outputs checked' : 'Cases using AI'));
        if (!forReview) cohort.append(middleAndMean(counts, n, scale),
          note('Category scores run from 1 to 5 in the order shown.', 'bench-scale-note'));
        if (personal && groups.length === 2) cohort.append(note(personal, 'bench-personal'));
      }
    }
    if (!forReview) {
      const period = collectionPeriod(group.data.collectionPeriod);
      cohort.append(note(period ? 'Collection period across all skills in this group · ' + period :
        'Collection period across all skills in this group is unavailable.', 'bench-period'));
    }
    return cohort;
  }

  function renderGroups() {
    renderReceipt();
    const signature = JSON.stringify([skillId, receipt, groups.map(group => [group.key, group.error,
      group.data?.threshold, group.data?.skills?.[skillId], group.data?.review, group.data?.collectionPeriod])]);
    if (signature === summarySignature) return false;
    summarySignature = signature;
    for (const section of [cards, reviewCards]) section.classList.toggle('bench-compare', groups.length === 2);
    cards.replaceChildren(...groups.map(group => groupCard(group, false)));
    reviewCards.replaceChildren(...groups.map(group => groupCard(group, true)));
    return true;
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
    const timeout = setTimeout(() => current.abort(), 12000);
    refreshButton.disabled = true;
    if (foreground) status.textContent = 'Checking responses…';
    const hadError = groups.some(group => group.error);
    await Promise.all(groups.map(async group => {
      const url = new URL(String(api).replace(/\/$/, '') + '/results', document.baseURI);
      url.search = new URLSearchParams({version: '2', ...group.filters});
      try {
        const response = await fetch(url, {signal: current.signal, credentials: 'omit', cache: 'no-store'});
        if (!response.ok) throw new Error('Results unavailable');
        const data = await response.json();
        const frequencySurvey = data?.version === 2 || (data?.version === undefined && data?.collectionPeriod);
        if (!frequencySurvey || !data.skills || !Number.isInteger(data.threshold) || data.threshold < 1) throw new Error('Invalid results');
        if (request !== current) return;
        if (current.signal.aborted) throw new Error('Request expired');
        group.data = data;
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
    status.textContent = failures ? (failures === groups.length ? 'Refresh failed' : 'One group could not be refreshed') :
      'Last checked ' + timeFormat.format(new Date());
    if (foreground || !!failures !== hadError) announcement.textContent = status.textContent;
    timer = setTimeout(() => refresh(false), 15000);
  }

  function show({skillId: requestedSkill, filters: requestedFilters = {}, compareTeamSize: compare = ''} = {}) {
    const wasVisible = visible;
    visible = true;
    skillId = skills.has(requestedSkill) ? requestedSkill : firstSkill;
    filters = Object.fromEntries(profileKeys.filter(key => choices[key].has(requestedFilters?.[key])).map(key => [key, requestedFilters[key]]));
    compareTeamSize = filters.teamSize && choices.teamSize.has(compare) && compare !== filters.teamSize ? compare : '';
    const confirmed = getReceipt();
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
    if (compareTeamSize) requestedGroups.push({...filters, teamSize: compareTeamSize});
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
    cancelRequest();
  }

  rateLink.addEventListener('click', event => followLink(event, 'survey', skillId));
  evidenceLink.addEventListener('click', event => followLink(event, 'map', skillId));
  skillSelect.addEventListener('change', () => navigate('results', skillSelect.value, routeOptions()));
  filterPanel.addEventListener('change', () => {
    const next = Object.fromEntries(profileKeys.filter(key => filterSelects[key].value).map(key => [key, filterSelects[key].value]));
    const second = next.teamSize && compareSelect.value !== next.teamSize ? compareSelect.value : '';
    navigate('results', skillId, {filters: next, compareTeamSize: second});
  });
  clearFilters.addEventListener('click', () => navigate('results', skillId, {filters: {}, compareTeamSize: ''}));
  refreshButton.addEventListener('click', () => refresh(true));
  document.addEventListener('visibilitychange', () => {
    if (!visible) return;
    if (document.hidden) cancelRequest();
    else refresh(true);
  });
  return {show, hide};
}
