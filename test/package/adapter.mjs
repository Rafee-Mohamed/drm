import assert from 'node:assert/strict';
import { Client } from '@elastic/elasticsearch';
import { createQueryEngine } from 'drm';
import {
  ElasticsearchCompiler,
  ElasticsearchExecutor,
  ElasticsearchMapping,
  ElasticsearchTransformer,
} from 'drm/elasticsearch';
import { model, query } from './core.mjs';

const client = new Client({ node: 'http://127.0.0.1:9200' });

try {
  const mapping = new ElasticsearchMapping({
    index: 'items',
    document: model,
    fields: [{ field: model.price, path: 'price' }],
  });
  const compiler = new ElasticsearchCompiler(mapping);
  const engine = createQueryEngine({
    compiler,
    executor: new ElasticsearchExecutor(client),
    transformer: new ElasticsearchTransformer(mapping),
  });
  const compiled = compiler.compile(query);

  assert.equal(compiled.request.index, 'items');
  assert.equal(compiled.query, query);
  assert.equal(typeof compiled.request.metrics[0].search, 'function');
  assert.equal(typeof engine.execute, 'function');
} finally {
  await client.close();
}
