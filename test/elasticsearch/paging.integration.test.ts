import { describe, expect, it } from 'vitest';
import { QueryBuilder } from '../../src/index.js';
import {
  ElasticsearchCompiler,
  ElasticsearchExecutor,
  ElasticsearchTransformer,
} from '../../src/elasticsearch/index.js';
import { createQueryEngine } from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';
import { setupElasticsearch } from './integration-fixture.js';

const { mapping, client } = setupElasticsearch();
const engine = createQueryEngine({
  compiler: new ElasticsearchCompiler(mapping, { pageSize: 1 }),
  executor: new ElasticsearchExecutor(client),
  transformer: new ElasticsearchTransformer(mapping),
});

describe('exact internal pagination', () => {
  it('fetches every matching document and nested entity across pages', async () => {
    const orders = await engine.execute(
      new QueryBuilder().fetch(qm.order).build(),
    );
    const lines = await engine.execute(
      new QueryBuilder().fetch(qm.line).build(),
    );

    expect(
      orders.rows[0]!.fetch.records.map((order) => order.id).sort(),
    ).toEqual(['one', 'three', 'two']);
    expect(
      lines.rows[0]!.fetch.records.map((line) => line.productId).sort(),
    ).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('limits related entities rather than source documents', async () => {
    const result = await engine.execute(
      new QueryBuilder().fetch(qm.line).limit(3).count(qm.line).build(),
    );

    expect(result.rows[0]!.fetch.records).toHaveLength(3);
    expect(result.rows[0]!.aggregates[0].value).toBe(5);
  });

  it('pages nullable groups and related fetches without dropping their bindings', async () => {
    const result = await engine.execute(
      new QueryBuilder()
        .groupBy(qm.line.rating)
        .count(qm.line)
        .fetch(qm.line)
        .build(),
    );

    expect(result.rows.map((row) => row.groups[0].value)).toEqual([
      null,
      1,
      2,
      4,
      5,
    ]);
    expect(
      result.rows.every(
        (row) => row.fetch.records.length === row.aggregates[0].value,
      ),
    ).toBe(true);
  });
});
