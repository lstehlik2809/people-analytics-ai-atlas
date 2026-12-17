// Each questionnaire keeps its original skill list when the current poll grows.
export const legacySkills = [
  'frame-decisions', 'design-measures', 'prioritize-work',
  'query-hr-data', 'harmonize-jobs', 'validate-data',
  'design-surveys', 'code-comments', 'interpret-feedback',
  'forecast-demand', 'evaluate-selection', 'estimate-impact',
  'build-charts', 'write-briefs', 'support-adoption',
  'audit-fairness', 'protect-privacy', 'monitor-ai'
];

export const caseSkills = [
  ...legacySkills, 'write-analysis-code', 'synthesize-research', 'analyze-interviews', 'document-data'
];

export const pollSkills = [
  ...caseSkills, 'diagnose-changes', 'predict-outcomes', 'validate-dashboards', 'automate-workflows', 'monitor-systems',
  'explore-data', 'analyze-surveys', 'plan-studies', 'check-scales', 'model-costs'
];
