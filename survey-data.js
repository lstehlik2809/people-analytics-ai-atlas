export const surveyApi = 'https://people-analytics-ai-atlas-survey.ludek-stehlik.workers.dev/api';
export const unfilteredThreshold = 5;
export const pollVersion = 4;
export const pollRefreshInterval = 30_000;

// Return counts in the given key order only for a disclosed, internally consistent summary.
export function disclosedCounts(summary, keys) {
  if (summary?.state !== 'available' || !Number.isSafeInteger(summary.n) || summary.n < unfilteredThreshold) return null;
  const counts = keys.map(key => summary.counts?.[key]);
  if (!counts.every(count => Number.isSafeInteger(count) && count >= 0)) return null;
  return counts.reduce((total, count) => total + count, 0) === summary.n ? counts : null;
}

export function pendingCount(cell) {
  return cell?.state === 'suppressed' && Number.isSafeInteger(cell.n) && cell.n > 0 && cell.n < unfilteredThreshold
    ? cell.n : null;
}

export function useShare(cell) {
  const counts = disclosedCounts(cell, ['yes', 'no']);
  return counts ? counts[0] / cell.n : null;
}

// During an outage keep a more recent successful read, labelled with its original time.
export function isOlderSnapshot(next, previous, checkedAt) {
  if (!previous || next.source !== 'snapshot') return false;
  const previousTime = previous.source === 'snapshot' ? Date.parse(previous.capturedAt) : checkedAt;
  return previousTime > Date.parse(next.capturedAt);
}

async function getJson(url, signal) {
  const timeout = AbortSignal.timeout(6000);
  const response = await fetch(url, {
    credentials: 'omit', cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  });
  if (!response.ok) throw new Error('Survey data unavailable');
  return response.json();
}

function assertWave(data) {
  if (data?.version !== pollVersion || !data.skills || !data.submissions || data.threshold !== unfilteredThreshold) {
    throw new Error('Unexpected survey wave or disclosure threshold');
  }
}

// Live quick-poll results, or the dated public snapshot when the API cannot be reached.
export async function fetchAtlasResults(api, signal) {
  try {
    const data = await getJson(api + '/results?version=' + pollVersion, signal);
    assertWave(data);
    return {data, source: 'live', capturedAt: null};
  } catch (error) {
    if (signal?.aborted) throw error;
    const snapshot = await getJson('results-snapshot.json', signal);
    if (snapshot?.version !== pollVersion || !Number.isFinite(Date.parse(snapshot.capturedAt))) {
      throw new Error('Dated snapshot unavailable');
    }
    assertWave(snapshot.data);
    return {data: snapshot.data, source: 'snapshot', capturedAt: snapshot.capturedAt};
  }
}

let accepting;
// The poll appears only once the live API confirms it accepts this questionnaire.
// Until then a visitor sees results and evidence, never a form that cannot save.
export function pollAccepting(api) {
  accepting ??= getJson(api + '/results?version=' + pollVersion)
    .then(data => { assertWave(data); return true; })
    .catch(() => { accepting = undefined; return false; });
  return accepting;
}

export async function sendPoll(api, ballot) {
  const response = await fetch(api + '/responses', {
    method: 'POST', keepalive: true, credentials: 'omit', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(ballot), signal: AbortSignal.timeout(15000)
  });
  if (response.status === 429) return {state: 'busy'};
  if (response.status === 409) return {state: 'conflict'};
  if (!response.ok) return {state: response.status >= 500 ? 'failed' : 'rejected'};
  return (await response.json()).ok === true ? {state: 'saved'} : {state: 'failed'};
}
