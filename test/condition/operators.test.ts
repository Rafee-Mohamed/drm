import { describe as suite, expect, it } from 'vitest';
import {
  and,
  describe,
  eq,
  gt,
  gte,
  isFalse,
  isIn,
  isNotIn,
  isNotNull,
  isNull,
  isTrue,
  lt,
  lte,
  not,
  notEq,
  or,
  within,
} from '../../src/index.js';
import { order } from '../../examples/retail-analytics/schema.js';

suite('condition operators', () => {
  it('keeps positive and negative comparisons distinct', () => {
    expect(eq(order.storeId, 1)).toMatchObject({ op: 'eq', value: 1 });
    expect(notEq(order.storeId, 1)).toMatchObject({ op: 'not_eq', value: 1 });
  });

  it.each([
    [gt, 'gt'],
    [gte, 'gte'],
    [lt, 'lt'],
    [lte, 'lte'],
  ] as const)('captures the ordered operator %s', (operator, op) => {
    expect(operator(order.lines.price, 10)).toMatchObject({ op, value: 10 });
  });

  it('retains field identity, rather than copying a database path', () => {
    const condition = eq(order.lines.category, 'books');

    expect(condition.field).toBe(order.lines.category);
    expect(describe(condition.field).id).toBe('order.lines.category');
  });

  it('snapshots membership values and preserves empty membership', () => {
    const values = ['web'];
    const condition = isIn(order.tags, values);

    values.push('changed');
    expect(condition.values).toEqual(['web']);
    expect(isIn(order.tags, []).values).toEqual([]);
    expect(isNotIn(order.tags, []).op).toBe('not_in');
    expect(Object.isFrozen(condition.values)).toBe(true);
  });

  it('captures dates without retaining a mutable Date instance', () => {
    const date = new Date('2025-01-01T00:00:00Z');
    const condition = gte(order.placedAt, date);

    date.setFullYear(2030);
    expect(condition.value).toBe('2025-01-01T00:00:00.000Z');
  });

  it('supports nullable fields and distinct presence checks', () => {
    expect(eq(order.lines.rating, null).value).toBeNull();
    expect(isNull(order.lines.note).op).toBe('is_null');
    expect(isNotNull(order.lines.note).op).toBe('is_not_null');
  });

  it('supports typed boolean checks', () => {
    expect(isTrue(order.cancelled).value).toBe(true);
    expect(isFalse(order.cancelled).value).toBe(false);
  });

  it('preserves parentheses, order, and explicit empty logical nodes', () => {
    const first = eq(order.storeId, 1);
    const second = eq(order.storeId, 2);
    const condition = and(first, or(second, not(first)), and());

    expect(condition.conditions[0]).toBe(first);
    expect(condition.conditions[1]).toEqual(or(second, not(first)));
    expect(condition.conditions[2]).toEqual(and());
    expect(or().conditions).toEqual([]);
    expect(Object.isFrozen(condition.conditions)).toBe(true);
  });

  it('represents independent requirements on different collection elements', () => {
    const books = within(order.lines, eq(order.lines.category, 'books'));
    const home = within(order.lines, eq(order.lines.category, 'home'));

    expect(and(books, home).conditions).toEqual([books, home]);
    expect(not(books).condition).toBe(books);
  });
});
