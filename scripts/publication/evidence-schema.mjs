import {freshnessLabels} from '../../source-metadata.js';

const text = {type: 'string', minLength: 1};
const url = {type: 'string', format: 'uri'};
const id = {type: 'string', pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$'};
const year = {type: 'integer', minimum: 1900};
const fields = names => Object.fromEntries(names.split(' ').map(key => [key, text]));
const list = (items, minItems = 0) => ({type: 'array', items, minItems});
const record = (properties, optional = []) => ({
  type: 'object', properties, required: Object.keys(properties).filter(key => !optional.includes(key))
});
const ref = name => ({$ref: '#/$defs/' + name});

export const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'People Analytics AI Atlas evidence dataset',
  description: 'Work areas contain skills, editorial guidance, AIHR dimension links, study records and optional worked pilots. Each source record describes its relevance to the specific skill where it appears.',
  ...record({areas: list(ref('area'), 1), frameworks: list(ref('framework')), competencies: list(ref('competency'), 1)}),
  $defs: {
    competency: record({id, title: text, description: text, domain: text}),
    competencyLink: record({id, reason: text}),
    area: record({id, title: text, summary: text, skills: list(ref('skill'), 1)}),
    skill: record({id, ...fields('title description grade stance risk verdict assessment aiUse failureMode outputCheck starterPrompt evidenceSummary'),
      gradeRationale: {...text, description: 'Editorial explanation of how the evidence supports the assigned grade for this skill.'},
      lastReviewed: {type: 'string', format: 'date'}, checklist: list(text, 1),
      competencyLinks: {...list(ref('competencyLink'), 1),
        description: 'First entry is the primary AIHR dimension. Additional entries describe related dimensions. All mappings are Atlas judgments.'},
      evidence: list(ref('source')), pilot: ref('pilot')}, ['pilot', 'gradeRationale']),
    source: {
      description: 'Vendor authorship and developer evaluation are coded separately. Neither field certifies independence.',
      ...record({...fields('title author kind role directness design publicationStatus finding limit'),
        year, url, dataUrl: url, updateUrl: url,
        freshness: {type: 'string', enum: freshnessLabels,
          description: 'Applicability of the cited finding at the skill review date. Current refers to a recent system or window, Historical to an earlier setting, Enduring to a method or risk, and Refresh needed to a claim requiring a new check. This label is separate from task fit or effectiveness.'},
        freshnessNote: {...text, description: 'Editorial reason for this label, including limits on transfer to current work.'},
        model: text, observedPeriod: text, evaluationDate: text, doi: text,
        vendorAuthored: {
          type: 'string', enum: ['yes', 'no', 'mixed'],
          description: 'Classify credited byline affiliations. Use yes when all are for-profit providers of relevant AI, analytics, workforce or assessment products or services. Use mixed when both a relevant vendor and another affiliation are credited. Use no when none qualify. Sponsorship, mentorship, a field site, provision of data or use of a tool alone do not count as vendor authorship.'
        },
        developerEvaluated: {
          type: 'boolean',
          description: 'True when the study summarized by this card evaluates at least one tool, pipeline, proposed method, workflow or comparison arm developed by an author or their employing organization. In multi-arm studies, name the relevant arm in the provenance note. Other arms may be externally developed. Building a benchmark, dataset or measurement instrument alone and reporting descriptive telemetry alone do not qualify. False covers third-party evaluation and descriptive sources with no focal evaluation.'
        },
        provenance: {...text, description: 'Factual note explaining the byline affiliations and the relationship between the developers and the cited evaluation.'},
        provenanceUrl: {...url, pattern: '^https?://', description: 'Primary source documenting the byline affiliations and the evaluation or descriptive finding.'}
      }, ['dataUrl', 'updateUrl', 'observedPeriod', 'evaluationDate', 'doi']),
      additionalProperties: false
    },
    pilot: record(fields('question input baseline check outcome stop')),
    framework: record({title: text, year, url, note: text})
  }
};
