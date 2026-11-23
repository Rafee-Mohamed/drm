import { createQueryEngine, type Query } from 'drm';
import {
  ElasticsearchCompiler,
  ElasticsearchExecutor,
  ElasticsearchTransformer,
} from 'drm/elasticsearch';
import { createClient, index } from './client.js';
import { ordersMapping } from './elasticsearch.js';
import * as queries from './queries.js';

const client = createClient();
const mapping = ordersMapping(index);
const engine = createQueryEngine({
  compiler: new ElasticsearchCompiler(mapping),
  executor: new ElasticsearchExecutor(client),
  transformer: new ElasticsearchTransformer(mapping),
});

async function show(name: string, query: Query): Promise<void> {
  const result = await engine.execute(query);

  console.log(`\n${name}`);
  console.table(
    result.rows.map((row) => ({
      groups: JSON.stringify(row.groups.map((group) => group.value)),
      aggregates: JSON.stringify(
        row.aggregates.map((aggregate) => aggregate.value),
      ),
      records: row.fetch?.records.length ?? 0,
    })),
  );
}

try {
  for (const [name, query] of Object.entries(queries)) {
    await show(name, query);
  }
} finally {
  await client.close();
}
