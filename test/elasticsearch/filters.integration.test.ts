import { describe, expect, it } from 'vitest';
import {
  QueryBuilder,
  and,
  or,
  not,
  eq,
  gt,
  gte,
  lt,
  lte,
  isIn,
  isNotIn,
  isNull,
  isNotNull,
  within,
} from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';
import { setupElasticsearch } from './integration-fixture.js';

const { engine } = setupElasticsearch();

describe('Elasticsearch relationship filters', () => {
  it('supports numeric/date ranges, membership, and Boolean composition', async () => {
    const condition = and(
      gte(qm.order.storeId, 1),
      lt(qm.order.storeId, 3),
      gt(qm.order.placedAt, new Date('2024-01-01T00:00:00Z')),
      lte(qm.order.placedAt, new Date('2024-01-03T00:00:00Z')),
      isIn(qm.order.id, ['two', 'three']),
      isNotIn(qm.order.id, ['two']),
      or(eq(qm.order.cancelled, false), eq(qm.order.storeId, 99)),
    );
    const result = await engine.execute(
      new QueryBuilder().where(condition).count(qm.order).build(),
    );

    expect(result.rows[0]!.aggregates[0].value).toBe(1);
  });

  it('distinguishes independent related matches from one-element correlation', async () => {
    const condition = and(
      eq(qm.order.lines.category, 'books'),
      eq(qm.order.lines.rating, 2),
    );
    const independent = await engine.execute(
      new QueryBuilder().where(condition).count(qm.order).build(),
    );
    const correlated = await engine.execute(
      new QueryBuilder()
        .where(within(qm.order.lines, condition))
        .count(qm.order)
        .build(),
    );

    expect(independent.rows[0]!.aggregates[0].value).toBe(1);
    expect(correlated.rows[0]!.aggregates[0].value).toBe(0);
  });

  it('preserves two levels of nested scope and negates the whole relationship condition', async () => {
    const condition = within(
      qm.order.lines,
      and(
        eq(qm.order.lines.category, 'books'),
        within(
          qm.order.lines.adjustments,
          lt(qm.order.lines.adjustments.amount, 0),
        ),
      ),
    );
    const matching = await engine.execute(
      new QueryBuilder().where(condition).count(qm.order).build(),
    );
    const excluded = await engine.execute(
      new QueryBuilder().where(not(condition)).count(qm.order).build(),
    );

    expect(matching.rows[0]!.aggregates[0].value).toBe(1);
    expect(excluded.rows[0]!.aggregates[0].value).toBe(2);
  });

  it('filters custom properties and customer properties through their mappings', async () => {
    const condition = and(
      within(
        qm.order.properties,
        and(
          eq(qm.order.properties.propertyId, 30),
          eq(qm.order.properties.value, 'north'),
        ),
      ),
      within(
        qm.order.customer.properties,
        eq(qm.order.customer.properties.value, 'gold'),
      ),
    );
    const result = await engine.execute(
      new QueryBuilder().where(condition).count(qm.order).build(),
    );

    expect(result.rows[0]!.aggregates[0].value).toBe(1);
  });

  it('handles nullable membership and missing indexed values', async () => {
    for (const condition of [
      eq(qm.order.lines.rating, null),
      isIn(qm.order.lines.rating, [null]),
    ]) {
      const result = await engine.execute(
        new QueryBuilder().where(condition).count(qm.order).build(),
      );

      expect(result.rows[0]!.aggregates[0].value).toBe(1);
    }

    const absent = await engine.execute(
      new QueryBuilder()
        .where(within(qm.order.lines, isNull(qm.order.lines.note)))
        .count(qm.order)
        .build(),
    );
    const present = await engine.execute(
      new QueryBuilder()
        .where(within(qm.order.lines, isNotNull(qm.order.lines.note)))
        .count(qm.order)
        .build(),
    );

    expect(absent.rows[0]!.aggregates[0].value).toBe(3);
    expect(present.rows[0]!.aggregates[0].value).toBe(1);
  });

  it('queries a keyword multi-field while fetch reads the original source property', async () => {
    const query = new QueryBuilder()
      .where(within(qm.order.lines, eq(qm.order.lines.note, 'gift wrap')))
      .fetch(qm.order)
      .limit(10)
      .build();
    const result = await engine.execute(query);

    expect(result.rows[0]!.fetch.records.map((order) => order.id)).toEqual([
      'two',
    ]);
    expect(result.rows[0]!.fetch.records[0]!.lines[1]!.note).toBe('gift wrap');
  });

  it('preserves empty logical and membership identities', async () => {
    const cases = [
      [and(), 3],
      [or(), 0],
      [isIn(qm.order.id, []), 0],
      [isNotIn(qm.order.id, []), 3],
    ] as const;

    for (const [condition, count] of cases) {
      const result = await engine.execute(
        new QueryBuilder().where(condition).count(qm.order).build(),
      );

      expect(result.rows[0]!.aggregates[0].value).toBe(count);
    }
  });
});
