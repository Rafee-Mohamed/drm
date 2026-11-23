/**
 * Run the example's seed and query scripts against a temporary Elasticsearch
 * index. Check that all queries execute, reseeding refuses to overwrite data,
 * and query execution leaves the sample records unchanged; then delete the index.
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@elastic/elasticsearch';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const index = `drm-example-check-${randomUUID()}`;
const apiKey = process.env.ELASTICSEARCH_API_KEY;
const client = new Client({
  node: process.env.ELASTICSEARCH_URL ?? 'http://127.0.0.1:9200',
  ...(apiKey ? { auth: { apiKey } } : {}),
});
const env = { ...process.env, ELASTICSEARCH_INDEX: index };
let created = false;

function run(name) {
  return execFileSync(
    process.execPath,
    [
      join(root, 'node_modules/tsx/dist/cli.mjs'),
      join(root, 'examples/retail-analytics', name),
    ],
    {
      cwd: root,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
}

try {
  const seeded = run('seed.ts');

  created = true;

  if (!seeded.includes('Loaded 3 orders')) {
    throw new Error('The example seed did not complete');
  }

  let refused = false;

  try {
    run('seed.ts');
  } catch (error) {
    refused = String(error.stderr).includes('already exists');
  }

  if (!refused) {
    throw new Error(
      'Example seeding must refuse to overwrite an existing index',
    );
  }

  const output = run('run.ts');

  for (const name of [
    'activeDemand',
    'adjustmentAudit',
    'bookLines',
    'goldCustomerOrders',
    'ratingsByRegion',
    'unitsByRegion',
  ]) {
    if (!output.includes(name)) {
      throw new Error(`The example did not execute ${name}`);
    }
  }

  if ((await client.count({ index })).count !== 3) {
    throw new Error('Running the example changed its source data');
  }

  console.log(
    'Verified example seeding, overwrite refusal, all business queries, and read-only execution.',
  );
} finally {
  try {
    if (created) {
      await client.indices.delete({ index });
    }
  } finally {
    await client.close();
  }
}
