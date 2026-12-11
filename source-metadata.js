export const provenanceFlags = [
  ['vendorAuthored', 'Vendor-authored'],
  ['developerEvaluated', 'Developer-evaluated']
];

const vendorLabels = {yes: 'Yes', no: 'No', mixed: 'Mixed'};

export function sourceDisplayValue(source, key) {
  if (key === 'vendorAuthored') return vendorLabels[source.vendorAuthored];
  if (key === 'developerEvaluated' && typeof source.developerEvaluated === 'boolean') {
    return source.developerEvaluated ? 'Yes' : 'No';
  }
  return source[key];
}
