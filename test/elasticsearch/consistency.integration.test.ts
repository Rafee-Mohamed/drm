import { describe, expect, it } from 'vitest';
import { createQueryEngine, QueryBuilder } from '../../src/index.js';
import {
  ElasticsearchCompiler,
  ElasticsearchExecutor,
  ElasticsearchTransformer,
  type ElasticsearchClient,
} from '../../src/elasticsearch/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';
import { documents } from '../../examples/retail-analytics/data.js';
import { setupElasticsearch } from './integration-fixture.js';

const { client, index, mapping } = setupElasticsearch();

describe('snapshot consistency during concurrent writes', () => {
  it('keeps group pages, counts, and fetches on the original index view', async () => {
    let changed = false;
    const observed: ElasticsearchClient = {
      openPointInTime: (request) => client.openPointInTime(request),
      closePointInTime: (request) => client.closePointInTime(request),
      search: async (request) => {
        const response = await client.search<unknown>(request);

        if (!changed) {
          changed = true;
          await client.index({
            index,
            id: 'late',
            refresh: true,
            document: { ...documents[0], order_id: 'late', store_id: 9 },
          });
        }

        return response;
      },
    };
    const engine = createQueryEngine({
      compiler: new ElasticsearchCompiler(mapping, { pageSize: 1 }),
      executor: new ElasticsearchExecutor(observed),
      transformer: new ElasticsearchTransformer(mapping),
    });
    const query = new QueryBuilder()
      .groupBy(qm.order.storeId)
      .count(qm.order)
      .fetch(qm.order)
      .build();
    const result = await engine.execute(query);

    expect((await client.count({ index })).count).toBe(4);
    expect(
      result.rows.map((row) => [
        row.groups[0].value,
        row.aggregates[0].value,
        row.fetch.records.length,
      ]),
    ).toEqual([
      [1, 2, 2],
      [2, 1, 1],
    ]);
  });
});
