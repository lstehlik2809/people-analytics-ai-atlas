import {element} from './ui.1aadd3ce1eb65207.js';
import {gradeLabel} from './workflow-model.70dea1f477754eef.js';

// Practitioner terms and phrases that should rank ahead of incidental mentions.
const aliases = {
  'frame-decisions': 'scoping intake stakeholder discovery problem framing',
  'design-measures': 'employee retention rate metric definition turnover kpi',
  'prioritize-work': 'prioritization backlog triage roadmap',
  'synthesize-research': 'literature review papers studies evidence synthesis',
  'query-hr-data': 'headcount reporting hr hris database sql',
  'harmonize-jobs': 'taxonomy occupation onet esco titles job mapping architecture',
  'validate-data': 'data cleaning validation reconciliation deduplication',
  'document-data': 'documentation metadata glossary',
  'design-surveys': 'questionnaire pulse employee engagement survey design engagement surveys',
  'code-comments': 'employee comments survey comments verbatims qualitative text analysis sentiment themes coding',
  'interpret-feedback': 'employee listening feedback participation response rate summarize comments summarise comments employee feedback summaries',
  'analyze-surveys': 'employee survey analysis engagement quantitative scoring likert weighting nonresponse',
  'check-scales': 'psychometrics psychometric scale validation factor analysis efa cfa measurement invariance',
  'explore-data': 'exploratory data analysis exploratory analysis eda anomalies patterns outliers',
  'plan-studies': 'experiment design study design sample size power analysis randomization pilot planning',
  'model-costs': 'cost benefit analysis roi business case financial modelling break even return on investment',
  'analyze-interviews': 'exit interview focus group qualitative analysis',
  'forecast-demand': 'workforce forecasting planning attrition turnover headcount prediction',
  'evaluate-selection': 'recruitment recruiting assessment validity screening resume hiring',
  'estimate-impact': 'causal inference impact evaluation program experiment a/b testing',
  'write-analysis-code': 'r python script notebook debugging',
  'diagnose-changes': 'why did turnover rise increase drop fall employee turnover metric change drivers root cause analysis diagnostic analysis trend composition mix shift decomposition',
  'predict-outcomes': 'predictive modeling modelling attrition model employee turnover risk prediction calibration machine learning validation',
  'validate-dashboards': 'hr dashboard validation dashboards check power bi powerbi tableau refresh row level security filters stale report',
  'automate-workflows': 'automation automate data pipeline etl recurring reports retry schedule scheduled jobs workflow',
  'monitor-systems': 'ai monitoring model drift ai deployment release rollback regression testing evaluation assistant',
  'build-charts': 'visualization visualisation graph plot',
  'write-briefs': 'report summary presentation storytelling executive briefing',
  'support-adoption': 'manager coaching adoption',
  'audit-fairness': 'adverse impact discrimination gender race resume screening analysis fairness',
  'protect-privacy': 'gdpr anonymization anonymisation pii redaction confidentiality',
  'monitor-ai': 'ai adoption monitoring usage'
};

function words(text) {
  return text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\bo[.* -]net\b/g, 'onet').replace(/\ba\s*\/\s*b\b/g, 'abtest')
    .match(/[a-z0-9]+/g) || [];
}

// Keep short terms such as R and HR exact. Match plurals in either direction
// without turning short word stems into broad matches for unrelated skills.
function matches(word, term) {
  if (term.length <= 2) return word === term;
  return word.startsWith(term) || word + 's' === term ||
    (word.endsWith('y') && word.slice(0, -1) + 'ies' === term);
}

// Rank skills whose title, description, verdict or AI use contain every query word.
export function findSkills(areas, query, limit = 6) {
  const terms = [...new Set(words(query))];
  if (!terms.length) return [];
  const phrase = terms.join(' ');
  const results = [];
  for (const area of areas) {
    for (const skill of area.skills) {
      const vocabulary = words(aliases[skill.id] || '');
      const fields = [
        [words(skill.title), 4],
        [vocabulary, 3],
        [words([skill.verdict, skill.description].join(' ')), 2],
        [words([skill.aiUse, skill.risk, area.title].join(' ')), 1]
      ];
      let score = 0;
      for (const term of terms) {
        const weight = fields.find(([list]) => list.some(word => matches(word, term)))?.[1];
        if (!weight) { score = 0; break; }
        score += weight;
      }
      if (!score) continue;
      // Prefer exact phrases such as “employee comments” over separate mentions.
      if (terms.length > 1 && (' ' + vocabulary.join(' ') + ' ').includes(' ' + phrase + ' ')) score += 2;
      results.push({area, skill, score});
    }
  }
  return results.sort((a, b) => b.score - a.score || a.skill.title.localeCompare(b.skill.title)).slice(0, limit);
}

export function createFinder({areas, href}) {
  const input = element('input', {type: 'search', id: 'task-search', autocomplete: 'off', spellcheck: 'false',
    placeholder: 'e.g. SQL, attrition, dashboards', 'aria-describedby': 'task-search-count', 'aria-controls': 'task-search-results'});
  const clear = element('button', {type: 'button', class: 'finder-clear', 'aria-label': 'Clear task search'}, 'Clear');
  const count = element('p', {id: 'task-search-count', class: 'finder-count', role: 'status'});
  const list = element('ul', {id: 'task-search-results', class: 'finder-results'});
  const node = element('div', {class: 'finder', role: 'search'},
    element('label', {for: 'task-search'}, 'Find a task'),
    element('div', {class: 'finder-field'}, input, clear), count, list);
  let renderedQuery;

  function update() {
    const query = input.value.trim();
    clear.hidden = !input.value;
    if (renderedQuery === query) {
      for (const link of list.querySelectorAll('a')) link.href = href(link.dataset.skill);
      return;
    }
    renderedQuery = query;
    const hits = findSkills(areas, query, Infinity);
    list.replaceChildren(...hits.map(({area, skill}) => {
      const link = element('a', {href: href(skill.id), 'data-skill': skill.id, 'data-search-hit': ''},
        element('strong', {}, skill.title),
        element('span', {class: 'finder-area'}, area.title),
        element('span', {class: 'finder-evidence'}, gradeLabel(skill.grade) + ' · ',
          element('b', {}, skill.stance)));
      return element('li', {}, link);
    }));
    list.scrollTop = 0;
    list.hidden = !hits.length;
    const payGap = /\b(pay|salary|compensation|wage)\b/i.test(query) && /\b(gaps?|equity|parity)\b/i.test(query);
    count.textContent = !hits.length && payGap ? 'Pay equity has no dedicated task yet. The bias audit covers applicant screening.' :
      !query ? '' : hits.length ? hits.length + (hits.length === 1 ? ' task matches.' : ' tasks match.') :
      'No matching tasks. Try a shorter search or clear it to browse the map.';
  }

  function reset() {
    input.value = '';
    update();
  }
  function clearSearch() {
    reset();
    input.focus();
  }
  clear.addEventListener('click', clearSearch);
  node.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing && input.value) {
      event.preventDefault();
      clearSearch();
    }
  });
  input.addEventListener('input', update);
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    const first = list.querySelector('a');
    if (event.key === 'Enter' && first) { event.preventDefault(); first.click(); }
    if (event.key === 'ArrowDown' && first) { event.preventDefault(); first.focus(); }
  });
  list.addEventListener('keydown', event => {
    const links = [...list.querySelectorAll('a')];
    const index = links.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' && index < links.length - 1) { event.preventDefault(); links[index + 1].focus(); }
    if (event.key === 'ArrowUp') { event.preventDefault(); (index > 0 ? links[index - 1] : input).focus(); }
  });
  update();
  return {node, update, reset};
}
