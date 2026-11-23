import { describe as suite, expect, it } from 'vitest';
import {
  and,
  avg,
  count,
  describe,
  eq,
  group,
  gt,
  isFalse,
  or,
  QueryBuilder,
  sum,
  within,
} from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';

suite('logical query plans', () => {
  it('represents the original cross-relationship query without a primary entity', () => {
    const condition = and(
      eq(qm.order.storeId, 1),
      isFalse(qm.order.cancelled),
      eq(qm.order.properties.propertyId, 30),
      eq(qm.order.lines.category, 'books'),
    );
    const plan = new QueryBuilder()
      .where(condition)
      .groupBy(qm.order.properties.value, qm.order.lines.rating)
      .count(qm.order.lines.rating)
      .fetch(qm.order)
      .limit(10)
      .build();

    expect(plan.condition).toEqual(condition);
    expect(
      plan.groups.map((expression) => describe(expression.field).id),
    ).toEqual(['order.properties.value', 'order.lines.rating']);
    expect(plan.aggregates).toEqual([count(qm.order.lines.rating)]);
    expect(plan.fetch).toEqual({ target: qm.order, limit: 10 });
    expect(Object.keys(plan)).toEqual([
      'condition',
      'groups',
      'aggregates',
      'fetch',
    ]);
  });

  it('treats one groupBy call and successive calls identically', () => {
    const combined = new QueryBuilder()
      .groupBy(qm.order.storeId, qm.order.lines.rating)
      .build();
    const successive = new QueryBuilder()
      .groupBy(qm.order.storeId)
      .groupBy(qm.order.lines.rating)
      .build();

    expect(successive).toEqual(combined);
  });

  it('supports aggregate-only queries and preserves expression order', () => {
    const plan = new QueryBuilder()
      .count(qm.line)
      .sum(qm.line.price)
      .avg(qm.line.price)
      .min(qm.line.price)
      .max(qm.line.price)
      .build();

    expect(plan.groups).toEqual([]);
    expect(plan.aggregates.map((expression) => expression.operation)).toEqual([
      'count',
      'sum',
      'avg',
      'min',
      'max',
    ]);
    expect(plan.fetch).toBeUndefined();
    expect(plan).not.toHaveProperty('condition');
  });

  it('distinguishes counting entities from counting field values', () => {
    const plan = new QueryBuilder()
      .count(qm.line)
      .count(qm.line.rating)
      .build();

    expect(describe(plan.aggregates[0].target).kind).toBe('entity');
    expect(describe(plan.aggregates[1].target).kind).toBe('field');
  });

  it('supports plain fetches and deep entity fetch targets', () => {
    const plain = new QueryBuilder().fetch(qm.line).build();
    const deep = new QueryBuilder()
      .fetch(qm.order.lines.adjustments)
      .limit(5)
      .build();

    expect(plain.fetch.target).toBe(qm.line);
    expect(plain.fetch).not.toHaveProperty('limit');
    expect(plain.groups).toEqual([]);
    expect(plain.aggregates).toEqual([]);
    expect(describe(deep.fetch.target).id).toBe('order.lines.adjustments');
  });

  it('adds fetches and aggregates in either order with the same meaning', () => {
    const first = new QueryBuilder()
      .count(qm.order.lines)
      .fetch(qm.order)
      .limit(2)
      .build();
    const second = new QueryBuilder()
      .fetch(qm.order)
      .limit(2)
      .count(qm.order.lines)
      .build();

    expect(first).toEqual(second);
  });

  it('supports select expressions and optional aliases without generated names', () => {
    const options = { as: 'branch' };
    const plan = new QueryBuilder()
      .groupBy(group(qm.order.properties.value, options))
      .select(
        count(qm.order.lines.rating, { as: 'responses' }),
        avg(qm.order.lines.price),
      )
      .build();

    options.as = 'changed';
    expect(plan.groups[0].as).toBe('branch');
    expect(plan.aggregates[0].as).toBe('responses');
    expect(plan.aggregates[1]).not.toHaveProperty('as');
    expect(plan.groups[0]).not.toHaveProperty('expressionId');
  });

  it('makes select() and fluent aggregate methods equivalent', () => {
    const first = new QueryBuilder()
      .select(count(qm.line.rating), sum(qm.line.price))
      .build();
    const second = new QueryBuilder()
      .count(qm.line.rating)
      .sum(qm.line.price)
      .build();

    expect(first).toEqual(second);
  });

  it('retains relationship quantifiers and Boolean structure', () => {
    const condition = or(
      within(
        qm.order.lines,
        and(eq(qm.order.lines.category, 'books'), gt(qm.order.lines.price, 20)),
      ),
      within(qm.order.lines, eq(qm.order.lines.category, 'home')),
    );
    const plan = new QueryBuilder().where(condition).fetch(qm.order).build();

    expect(plan.condition).toEqual(condition);
    expect(plan.condition).not.toBe(condition);
  });
});
