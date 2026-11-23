import { describe, expect, it } from 'vitest';
import {
  avg,
  count,
  group,
  max,
  min,
  QueryBuilder,
  sum,
  type AggregateExpression,
} from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';

describe('query expressions', () => {
  it.each([sum, avg, min, max])(
    'accepts integer, floating point, and nullable numeric fields',
    (operation) => {
      expect(operation(qm.line.price).target).toBe(qm.line.price);
      expect(operation(qm.line.quantity).target).toBe(qm.line.quantity);
      expect(operation(qm.line.rating).target).toBe(qm.line.rating);
    },
  );

  it('does not retain mutable alias options', () => {
    const options = { as: 'total' };
    const expression = sum(qm.line.price, options);

    options.as = 'changed';
    expect(expression.as).toBe('total');
    expect(Object.isFrozen(expression)).toBe(true);
  });

  it('does not treat aliases as distinct calculations', () => {
    expect(() =>
      new QueryBuilder().select(
        count(qm.line, { as: 'first' }),
        count(qm.line, { as: 'second' }),
      ),
    ).toThrow('Duplicate aggregate');
  });

  it('rejects malformed manually assembled aggregate expressions', () => {
    const invalid: unknown[] = [
      null,
      { kind: 'aggregate', operation: 'unknown', target: qm.line.price },
      { kind: 'aggregate', operation: 'sum', target: qm.line.category },
      { kind: 'group', field: qm.line.price },
    ];

    for (const value of invalid) {
      expect(() =>
        new QueryBuilder().select(value as AggregateExpression),
      ).toThrow();
    }
  });

  it('permits distinct calculations on the same field without aliases', () => {
    const plan = new QueryBuilder()
      .select(count(qm.line.price), sum(qm.line.price), avg(qm.line.price))
      .build();

    expect(plan.aggregates).toHaveLength(3);
    expect(plan.aggregates.every((expression) => !('as' in expression))).toBe(
      true,
    );
    expect(group(qm.line.category)).not.toHaveProperty('as');
  });
});
