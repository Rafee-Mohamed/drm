import { describe, expect, it } from 'vitest';
import {
  count,
  eq,
  group,
  QueryBuilder,
  type AggregateExpression,
  type Condition,
  type GroupExpression,
} from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';

describe('immutable queries', () => {
  it('branches without sharing clause changes', () => {
    const start = new QueryBuilder();

    expect(Object.isFrozen(start)).toBe(true);
    const first = start.where(eq(qm.order.storeId, 1)).count(qm.order);
    const second = start.where(eq(qm.order.storeId, 2)).fetch(qm.line);
    const original = first.build();
    const grouped = first.groupBy(qm.order.properties.value).build();

    expect(Object.isFrozen(first)).toBe(true);

    expect(original.groups).toEqual([]);
    expect(grouped.groups).toHaveLength(1);
    expect(second.build().condition).toMatchObject({ value: 2 });
    expect(original.condition).toMatchObject({ value: 1 });
  });

  it('copies mutable structural conditions without freezing caller-owned objects', () => {
    const values = ['books'];
    const leaf = {
      kind: 'membership' as const,
      op: 'in' as const,
      field: qm.line.category,
      values,
    };
    const children: Condition[] = [leaf];
    const condition = {
      kind: 'logical' as const,
      op: 'and' as const,
      conditions: children,
    };
    const query = new QueryBuilder().where(condition).fetch(qm.line);

    values.push('home');
    children.push(eq(qm.line.price, 999));

    expect(query.build().condition).toMatchObject({
      conditions: [{ values: ['books'] }],
    });
    expect(Object.isFrozen(condition)).toBe(false);
    expect(Object.isFrozen(values)).toBe(false);
  });

  it('copies manually assembled group and aggregate expressions', () => {
    const grouping = { ...group(qm.line.category), as: 'category' };
    const expression = { ...count(qm.line.rating), as: 'ratings' };
    const query = new QueryBuilder().groupBy(grouping).select(expression);

    grouping.as = 'changed';
    expression.as = 'changed';
    expect(query.build().groups[0].as).toBe('category');
    expect(query.build().aggregates[0].as).toBe('ratings');
  });

  it('snapshots dynamically supplied expression arrays', () => {
    const groups: GroupExpression[] = [group(qm.line.category)];
    const aggregates: AggregateExpression[] = [count(qm.line.rating)];
    const query = new QueryBuilder().groupBy(...groups).select(...aggregates);

    groups.length = 0;
    aggregates.length = 0;
    expect(query.build().groups).toHaveLength(1);
    expect(query.build().aggregates).toHaveLength(1);
  });

  it('freezes all owned plan containers', () => {
    const plan = new QueryBuilder()
      .where(eq(qm.line.price, 20))
      .groupBy(qm.line.category)
      .count(qm.line.rating)
      .fetch(qm.line)
      .limit(1)
      .build();

    for (const owned of [
      plan,
      plan.condition,
      plan.groups,
      plan.groups[0],
      plan.aggregates,
      plan.aggregates[0],
      plan.fetch,
    ]) {
      expect(Object.isFrozen(owned)).toBe(true);
    }

    expect(() => Object.assign(plan.fetch, { limit: 500 })).toThrow();
  });

  it('changing a fetch limit leaves earlier queries and aggregate inputs untouched', () => {
    const base = new QueryBuilder()
      .groupBy(qm.line.category)
      .count(qm.line.rating)
      .fetch(qm.line);
    const small = base.limit(1).build();
    const larger = base.limit(10).build();

    expect(base.build().fetch).not.toHaveProperty('limit');
    expect(small.fetch.limit).toBe(1);
    expect(larger.fetch.limit).toBe(10);
    expect(small.groups).toEqual(larger.groups);
    expect(small.aggregates).toEqual(larger.aggregates);
  });
});
