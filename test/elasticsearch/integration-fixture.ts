import { randomUUID } from 'node:crypto';
import { Client } from '@elastic/elasticsearch';
import { afterAll, beforeAll } from 'vitest';
import { createQueryEngine } from '../../src/index.js';
import {
  ElasticsearchCompiler,
  ElasticsearchExecutor,
  ElasticsearchTransformer,
} from '../../src/elasticsearch/index.js';
import { ordersMapping } from '../../examples/retail-analytics/elasticsearch.js';
import { documents } from '../../examples/retail-analytics/data.js';
import { indexMapping } from '../../examples/retail-analytics/index-mapping.js';

/** Each suite owns a fresh index and deletes only that index after verification. */
export function setupElasticsearch() {
  const client = new Client({
    node: process.env.ELASTICSEARCH_URL ?? 'http://127.0.0.1:9200',
  });
  const index = `drm-integration-${randomUUID()}`;
  const mapping = ordersMapping(index);
  const engine = createQueryEngine({
    compiler: new ElasticsearchCompiler(mapping),
    executor: new ElasticsearchExecutor(client),
    transformer: new ElasticsearchTransformer(mapping),
  });
  let created = false;

  beforeAll(async () => {
    await client.indices.create({ index, mappings: indexMapping });
    created = true;
    const indexed = await client.bulk({
      refresh: true,
      operations: documents.flatMap((document) => [
        { index: { _index: index } },
        document,
      ]),
    });

    if (indexed.errors) {
      throw new Error('Failed to index integration fixtures');
    }
  }, 30_000);
  afterAll(async () => {
    try {
      if (created) {
        await client.indices.delete({ index });
      }
    } finally {
      await client.close();
    }
  });

  return { engine, client, mapping, index };
}
