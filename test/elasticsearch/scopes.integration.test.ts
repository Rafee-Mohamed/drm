import { describe, expect, it } from 'vitest';
import { QueryBuilder, and, eq } from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';
import { ratingsByRegion as showcase } from '../../examples/retail-analytics/query.js';
import { setupElasticsearch } from './integration-fixture.js';

const { engine } = setupElasticsearch();

function values(result: Awaited<ReturnType<typeof engine.execute>>) {
  return result.rows.map((row) => [
    row.groups.map((group) => group.value),
    row.aggregates.map((aggregate) => aggregate.value),
  ]);
}

describe('cross-collection analytics', () => {
  it('runs the full business query with custom properties and line ratings', async () => {
    const result = await engine.execute(showcase);

    expect(values(result)).toEqual([
      [
        ['north', 2],
        [1, 20],
      ],
      [
        ['north', 5],
        [1, 10],
      ],
    ]);
    expect(result.rows.every((row) => row.fetch.records[0]!.id === 'one')).toBe(
      true,
    );
  });

  it('reapplies an earlier collection grouping after returning to the document', async () => {
    const query = new QueryBuilder()
      .groupBy(qm.line.category, qm.order.storeId)
      .count(qm.order)
      .sum(qm.line.price)
      .fetch(qm.line)
      .build();
    const result = await engine.execute(query);

    expect(values(result)).toEqual([
      [
        ['books', 1],
        [2, 80],
      ],
      [
        ['home', 1],
        [1, 20],
      ],
      [
        ['home', 2],
        [1, 50],
      ],
    ]);
    expect(result.rows[0]!.fetch.records.map((line) => line.productId)).toEqual(
      ['a', 'c', 'd'],
    );
  });

  it('joins sibling collections without mixing custom property records', async () => {
    const query = new QueryBuilder()
      .where(eq(qm.order.properties.propertyId, 30))
      .groupBy(qm.order.properties.value, qm.line.category)
      .count(qm.line)
      .sum(qm.line.price)
      .build();

    expect(values(await engine.execute(query))).toEqual([
      [
        ['north', 'books'],
        [1, 10],
      ],
      [
        ['north', 'home'],
        [2, 70],
      ],
      [
        ['south', 'books'],
        [2, 70],
      ],
    ]);
  });

  it('keeps parent lines correlated with selected adjustment records', async () => {
    const query = new QueryBuilder()
      .groupBy(qm.adjustment.kind, qm.line.category)
      .count(qm.order)
      .sum(qm.line.price)
      .sum(qm.adjustment.amount)
      .fetch(qm.line)
      .build();
    const result = await engine.execute(query);

    expect(values(result)).toEqual([
      [
        ['discount', 'books'],
        [1, 10, -1],
      ],
      [
        ['fee', 'books'],
        [1, 40, 2],
      ],
    ]);
    expect(
      result.rows.map((row) => row.fetch.records.map((line) => line.productId)),
    ).toEqual([['a'], ['d']]);
  });

  it('groups nullable and optional fields with typed missing buckets', async () => {
    const ratings = await engine.execute(
      new QueryBuilder()
        .groupBy(qm.line.rating)
        .count(qm.line)
        .avg(qm.line.price)
        .fetch(qm.line)
        .build(),
    );

    expect(values(ratings)).toEqual([
      [[null], [1, 30]],
      [[1], [1, 50]],
      [[2], [1, 20]],
      [[4], [1, 40]],
      [[5], [1, 10]],
    ]);
    expect(ratings.rows[0]!.fetch.records[0]!.productId).toBe('c');

    const notes = await engine.execute(
      new QueryBuilder()
        .groupBy(qm.line.note)
        .count(qm.line)
        .count(qm.line.note)
        .build(),
    );

    expect(values(notes)).toEqual([
      [[null], [4, 0]],
      [['gift wrap'], [1, 1]],
    ]);
  });

  it('fetches independent one/many/deep entity entry points', async () => {
    const lines = await engine.execute(
      new QueryBuilder()
        .where(eq(qm.line.category, 'books'))
        .fetch(qm.line)
        .build(),
    );
    const customers = await engine.execute(
      new QueryBuilder()
        .where(eq(qm.customer.address.city, 'Chennai'))
        .fetch(qm.customer)
        .build(),
    );
    const adjustments = await engine.execute(
      new QueryBuilder()
        .where(
          and(
            eq(qm.line.category, 'books'),
            eq(qm.adjustment.kind, 'discount'),
          ),
        )
        .fetch(qm.adjustment)
        .build(),
    );

    expect(lines.rows[0]!.fetch.records.map((line) => line.productId)).toEqual([
      'a',
      'c',
      'd',
    ]);
    expect(
      customers.rows[0]!.fetch.records.map((customer) => customer.id),
    ).toEqual(['a', 'c']);
    expect(adjustments.rows[0]!.fetch.records).toEqual([
      { kind: 'discount', amount: -1 },
    ]);
  });
});
