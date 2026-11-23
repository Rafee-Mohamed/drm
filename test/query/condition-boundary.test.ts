import { describe, expect, it } from 'vitest';
import {
  and,
  eq,
  gte,
  isIn,
  isNull,
  not,
  or,
  QueryBuilder,
  within,
  type Condition,
} from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';

const makePlan = (value: unknown) =>
  new QueryBuilder()
    .where(value as Condition)
    .fetch(qm.order)
    .build();

describe('conditions at the query boundary', () => {
  it('keeps empty Boolean nodes, nulls, and captured dates intact', () => {
    const condition = and(
      and(),
      or(),
      isIn(qm.order.tags, []),
      eq(qm.order.lines.rating, null),
      isNull(qm.order.lines.note),
      gte(qm.order.placedAt, new Date('2025-01-01')),
    );

    expect(makePlan(condition).condition).toEqual(condition);
  });

  it('does not mistake a reused subtree for a cycle', () => {
    const shared = eq(qm.order.storeId, 1);
    const condition = or(and(shared, not(shared)), shared);

    expect(makePlan(condition).condition).toEqual(condition);
  });

  it('rejects an actual cycle instead of recursing forever', () => {
    const cyclic = {
      kind: 'not' as const,
      condition: null as unknown as Condition,
    };

    cyclic.condition = cyclic;
    expect(() => makePlan(cyclic)).toThrow('cycles');
  });

  it.each([null, undefined, 1, { kind: 'unknown' }, { kind: 'not' }])(
    'rejects malformed condition %o',
    (input) => {
      expect(() => makePlan(input)).toThrow();
    },
  );

  it.each([
    { kind: 'comparison', op: 'unknown', field: qm.order.storeId, value: 1 },
    { kind: 'comparison', op: 'eq', field: qm.order.storeId, value: 'wrong' },
    {
      kind: 'comparison',
      op: 'eq',
      field: qm.order.placedAt,
      value: 'invalid-date',
    },
    {
      kind: 'comparison',
      op: 'gt',
      field: qm.order.lines.category,
      value: 'books',
    },
    { kind: 'comparison', op: 'gt', field: qm.order.lines.rating, value: null },
    {
      kind: 'membership',
      op: 'in',
      field: qm.order.storeId,
      values: ['wrong'],
    },
    { kind: 'membership', op: 'in', field: qm.order.storeId, values: null },
    { kind: 'membership', op: 'in', field: qm.order, values: [] },
    { kind: 'presence', op: 'unknown', field: qm.order.storeId },
    { kind: 'logical', op: 'and', conditions: 'wrong' },
  ])('rejects invalid structural input: %o', (input) => {
    expect(() => makePlan(input)).toThrow();
  });

  it('rejects parent, sibling, and independently entered fields inside within', () => {
    const invalid = [
      eq(qm.order.storeId, 1),
      eq(qm.order.properties.propertyId, 30),
      eq(qm.line.price, 20),
    ];

    for (const condition of invalid) {
      expect(() => makePlan(within(qm.order.lines, condition))).toThrow(
        'another scope',
      );
    }
  });

  it('allows nested related entities and preserves enclosing NOT', () => {
    const condition = not(
      within(
        qm.order.lines,
        and(
          eq(qm.order.lines.category, 'books'),
          within(
            qm.order.lines.adjustments,
            eq(qm.order.lines.adjustments.kind, 'discount'),
          ),
        ),
      ),
    );

    expect(makePlan(condition).condition).toEqual(condition);
  });
});
