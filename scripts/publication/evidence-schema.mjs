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
  description: 'Work areas contain skills, editorial guidance, study records and optional worked pilots. Each source record describes its relevance to the specific skill where it appears.',
  ...record({areas: list(ref('area'), 1), frameworks: list(ref('framework'))}),
  $defs: {
    area: record({id, title: text, summary: text, skills: list(ref('skill'), 1)}),
    skill: record({id, ...fields('title description grade stance risk verdict assessment aiUse failureMode outputCheck starterPrompt evidenceSummary'),
      lastReviewed: {type: 'string', format: 'date'}, checklist: list(text, 1),
      evidence: list(ref('source')), pilot: ref('pilot')}, ['pilot']),
    source: record({...fields('title author kind role directness design independence publicationStatus finding limit'),
      year, url, dataUrl: url, model: text, observedPeriod: text, evaluationDate: text, doi: text, provenance: text},
      ['dataUrl', 'observedPeriod', 'evaluationDate', 'doi', 'provenance']),
    pilot: record(fields('question input baseline check outcome stop')),
    framework: record({title: text, year, url, note: text})
  }
};
