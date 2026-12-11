export const surveyApi = 'https://people-analytics-ai-atlas-survey.ludek-stehlik.workers.dev/api';
export const unfilteredThreshold = 10;

async function getJson(url, signal) {
  const timeout = AbortSignal.timeout(6000);
  const response = await fetch(url, {
    credentials: 'omit', cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  });
  if (!response.ok) throw new Error('Survey data unavailable');
  return response.json();
}

function assertWave(data, filtered) {
  if (data?.version !== 3 || !data.skills || !data.submissions || data.threshold !== (filtered ? 20 : unfilteredThreshold)) {
    throw new Error('Unexpected survey wave or disclosure threshold');
  }
}

export async function fetchAtlasResults(api, filters = {}, signal) {
  const params = new URLSearchParams({version: '3'});
  for (const key of ['teamSize', 'companySize', 'hq']) {
    if (filters[key]) params.set(key, filters[key]);
  }
  const filtered = params.size > 1;
  try {
    const data = await getJson(api + '/results?' + params, signal);
    assertWave(data, filtered);
    return {data, source: 'live', capturedAt: null};
  } catch (error) {
    if (signal?.aborted || filtered) throw error;
    const snapshot = await getJson('results-snapshot.json', signal);
    if (snapshot?.version !== 3 || !Number.isFinite(Date.parse(snapshot.capturedAt))) {
      throw new Error('Dated snapshot unavailable');
    }
    assertWave(snapshot.data, false);
    return {data: snapshot.data, source: 'snapshot', capturedAt: snapshot.capturedAt};
  }
}
