import { writeFile } from 'node:fs/promises';

const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
const name = 'people-analytics-ai-atlas-survey';

if (!/^[a-f0-9]{32}$/i.test(account ?? '') || !token) {
  throw new Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN before deploying.');
}

async function databaseRequest(path, options = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error('Cloudflare D1 request failed: ' + result.errors?.map(error => error.message).join(', '));
  }
  return result.result;
}

const databases = await databaseRequest('?name=' + encodeURIComponent(name));
const database = databases.find(item => item.name === name)
  ?? await databaseRequest('', {method: 'POST', body: JSON.stringify({name})});

await writeFile('wrangler.deploy.json', JSON.stringify({
  name,
  main: 'worker/index.js',
  compatibility_date: '2026-06-01',
  account_id: account,
  workers_dev: true,
  ratelimits: [{
    name: 'SURVEY_WRITE_LIMIT',
    namespace_id: '719033',
    simple: {limit: 60, period: 60}
  }],
  d1_databases: [{
    binding: 'DB',
    database_name: name,
    database_id: database.uuid,
    migrations_dir: 'drizzle'
  }]
}, null, 2) + '\n');
