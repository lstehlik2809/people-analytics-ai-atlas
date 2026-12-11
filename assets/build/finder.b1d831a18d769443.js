import {element} from './ui.1aadd3ce1eb65207.js';

// Everyday words practitioners use that do not appear in a skill's own text.
const aliases = {
  'query-hr-data': 'headcount report hris database',
  'harmonize-jobs': 'taxonomy occupation onet esco titles',
  'design-surveys': 'questionnaire engagement pulse',
  'code-comments': 'verbatims qualitative text analysis sentiment themes',
  'forecast-demand': 'workforce planning attrition turnover headcount',
  'evaluate-selection': 'recruiting assessment validity screening',
  'estimate-impact': 'causal program evaluation experiment a/b roi',
  'write-analysis-code': 'r python script notebook debugging',
  'build-charts': 'dashboard visualization graph plot',
  'write-briefs': 'report summary presentation storytelling',
  'audit-fairness': 'adverse impact discrimination equity pay gap',
  'protect-privacy': 'gdpr anonymization pii redaction confidentiality',
  'synthesize-research': 'literature review papers studies'
};

function words(text) {
  return text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9/]+/g) || [];
}

// Rank skills whose title, description, verdict or AI use contain every query word.
export function findSkills(areas, query, limit = 6) {
  const terms = words(query);
  if (!terms.length) return [];
  const results = [];
  for (const area of areas) {
    for (const skill of area.skills) {
      // Title words count most, then the summary and everyday aliases, then the longer text.
      const fields = [[skill.title, 4], [[skill.verdict, skill.description, aliases[skill.id] || ''].join(' '), 2],
        [[skill.aiUse, skill.risk, area.title].join(' '), 1]].map(([text, weight]) => [words(text), weight]);
      const has = (list, term) => list.some(word => term.length <= 2 ? word === term : word.startsWith(term));
      let score = 0;
      for (const term of terms) {
        const weight = fields.find(([list]) => has(list, term))?.[1];
        if (!weight) { score = 0; break; }
        score += weight;
      }
      if (score) results.push({area, skill, score});
    }
  }
  return results.sort((a, b) => b.score - a.score || a.skill.title.localeCompare(b.skill.title)).slice(0, limit);
}

export function createFinder({areas, href}) {
  const input = element('input', {type: 'search', id: 'task-search', autocomplete: 'off', spellcheck: 'false',
    placeholder: 'e.g. SQL, survey items, attrition, bias', 'aria-describedby': 'task-search-count', 'aria-controls': 'task-search-results'});
  const count = element('p', {id: 'task-search-count', class: 'finder-count', role: 'status'});
  const list = element('ul', {id: 'task-search-results', class: 'finder-results'});
  const node = element('div', {class: 'finder', role: 'search'},
    element('label', {for: 'task-search'}, 'Find a task'), input, count, list);

  function update() {
    const query = input.value.trim();
    const matches = findSkills(areas, query);
    list.replaceChildren(...matches.map(({area, skill}) => element('li', {},
      element('a', {href: href(skill.id)}, element('strong', {}, skill.title), element('span', {}, area.title + ' · ' + skill.stance)))));
    list.hidden = !matches.length;
    count.textContent = !query ? '' : matches.length ? matches.length + (matches.length === 1 ? ' task matches.' : ' tasks match.') :
      'No task matches. Try another word or choose a work area below.';
  }

  input.addEventListener('input', update);
  input.addEventListener('keydown', event => {
    const first = list.querySelector('a');
    if (event.key === 'Enter' && first) { event.preventDefault(); first.click(); }
    if (event.key === 'ArrowDown' && first) { event.preventDefault(); first.focus(); }
    if (event.key === 'Escape') { input.value = ''; update(); }
  });
  list.addEventListener('keydown', event => {
    const links = [...list.querySelectorAll('a')];
    const index = links.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' && index < links.length - 1) { event.preventDefault(); links[index + 1].focus(); }
    if (event.key === 'ArrowUp') { event.preventDefault(); (index > 0 ? links[index - 1] : input).focus(); }
  });
  update();
  return {node, reset() { input.value = ''; update(); }};
}
