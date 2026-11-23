import { describe, expect, it } from 'vitest';
import { QueryBuilder, createQueryEngine, eq } from '../../src/index.js';
import {
  ElasticsearchCompiler,
  ElasticsearchExecutor,
  ElasticsearchTransformer,
} from '../../src/elasticsearch/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';
import { setupElasticsearch } from './integration-fixture.js';

const { engine, client, mapping } = setupElasticsearch();

describe('Elasticsearch analytics and fetching', () => {
  it('fetches domain-shaped records with dates, related objects, nulls, and optional fields', async () => {
    const result = await engine.execute(
      new QueryBuilder()
        .where(eq(qm.order.id, 'two'))
        .fetch(qm.order)
        .limit(10)
        .build(),
    );
    const records = result.rows[0]!.fetch.records;

    expect(records).toHaveLength(1);
    const order = records[0]!;

    expect(order.id).toBe('two');
    expect(order.placedAt).toEqual(new Date('2024-01-02T00:00:00Z'));
    expect(order.customer.address.city).toBe('Madurai');
    expect(order.lines[0]!.rating).toBeNull();
    expect(order.lines[0]).not.toHaveProperty('note');
    expect(order.lines[1]!.note).toBe('gift wrap');
    expect(order).not.toHaveProperty('order_id');
  });

  it('calculates document count, value count, sum, average, minimum, and maximum', async () => {
    const result = await engine.execute(
      new QueryBuilder()
        .count(qm.order)
        .count(qm.order.id)
        .sum(qm.order.storeId)
        .avg(qm.order.storeId)
        .min(qm.order.storeId)
        .max(qm.order.storeId)
        .build(),
    );

    expect(result.rows[0]!.aggregates.map((entry) => entry.value)).toEqual([
      3,
      3,
      4,
      4 / 3,
      1,
      2,
    ]);
  });

  it('returns empty-input metric identities without inventing missing averages', async () => {
    const result = await engine.execute(
      new QueryBuilder()
        .where(eq(qm.order.id, 'absent'))
        .count(qm.order)
        .sum(qm.order.storeId)
        .avg(qm.order.storeId)
        .min(qm.order.storeId)
        .max(qm.order.storeId)
        .build(),
    );

    expect(result.rows[0]!.aggregates.map((entry) => entry.value)).toEqual([
      0,
      0,
      null,
      null,
      null,
    ]);
  });

  it('returns ordered grouping values and fetches records per final group', async () => {
    const query = new QueryBuilder()
      .groupBy(qm.order.storeId, qm.order.cancelled)
      .count(qm.order)
      .fetch(qm.order)
      .limit(1)
      .build();
    const result = await engine.execute(query);

    expect(result.rows).toHaveLength(3);
    expect(
      result.rows.map((row) => row.groups.map((group) => group.value)),
    ).toEqual([
      [1, false],
      [1, true],
      [2, false],
    ]);

    for (const row of result.rows) {
      expect(row.groups[0].expression).toBe(query.groups[0]);
      expect(row.fetch.records).toHaveLength(1);
      expect(row.fetch.records[0]!.storeId).toBe(row.groups[0].value);
      expect(row.fetch.records[0]!.cancelled).toBe(row.groups[1].value);
      expect(row.aggregates[0].value).toBe(1);
    }
  });

  it('decodes date group keys and keeps fetch limits separate from counts', async () => {
    const dated = await engine.execute(
      new QueryBuilder().groupBy(qm.order.placedAt).count(qm.order).build(),
    );

    expect(dated.rows.every((row) => row.groups[0].value instanceof Date)).toBe(
      true,
    );

    for (const limit of [0, 1]) {
      const result = await engine.execute(
        new QueryBuilder()
          .groupBy(qm.order.storeId)
          .count(qm.order)
          .fetch(qm.order)
          .limit(limit)
          .build(),
      );

      expect(result.rows.map((row) => row.aggregates[0].value)).toEqual([2, 1]);
      expect(
        result.rows.every((row) => row.fetch.records.length === limit),
      ).toBe(true);
    }
  });

  it('pages through all groups without truncating analytics', async () => {
    const limited = createQueryEngine({
      compiler: new ElasticsearchCompiler(mapping, { pageSize: 1 }),
      executor: new ElasticsearchExecutor(client),
      transformer: new ElasticsearchTransformer(mapping),
    });

    const result = await limited.execute(
      new QueryBuilder().groupBy(qm.order.storeId).count(qm.order).build(),
    );

    expect(result.rows.map((row) => row.groups[0].value)).toEqual([1, 2]);
  });
});
