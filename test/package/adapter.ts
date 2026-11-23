import { Client } from '@elastic/elasticsearch';
import { createQueryEngine } from 'drm';
import {
  ElasticsearchMapping,
  ElasticsearchCompiler,
  ElasticsearchExecutor,
  ElasticsearchTransformer,
} from 'drm/elasticsearch';
import { model, query } from './core.js';

// Compile-only consumer. No database operation is executed by this fixture.
const mapping = new ElasticsearchMapping({
  index: 'items',
  document: model,
  fields: [{ field: model.price, path: 'price' }],
});
const client = new Client({ node: 'http://127.0.0.1:9200' });
const engine = createQueryEngine({
  compiler: new ElasticsearchCompiler(mapping),
  executor: new ElasticsearchExecutor(client),
  transformer: new ElasticsearchTransformer(mapping),
});
const result = engine.execute(query);

void result;
