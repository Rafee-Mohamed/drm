import { describe, expect, it } from 'vitest';
import { eq, gt, isFalse, isIn, within } from '../../src/index.js';
import { order } from '../../examples/retail-analytics/schema.js';

describe('untyped condition input', () => {
  it.each([NaN, Infinity, -Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid integer %s',
    (value) => expect(() => eq(order.storeId, value)).toThrow(),
  );

  it('rejects invalid dates and incompatible operands', () => {
    expect(() => eq(order.placedAt, new Date('invalid'))).toThrow('valid Date');
    // @ts-expect-error numeric fields reject strings
    expect(() => eq(order.storeId, '1')).toThrow('finite number');
    // @ts-expect-error non-nullable fields reject null
    expect(() => eq(order.storeId, null)).toThrow('not nullable');
    // @ts-expect-error boolean operations require boolean fields
    expect(() => isFalse(order.storeId)).toThrow('boolean field');
    // @ts-expect-error comparisons require ordered fields
    expect(() => gt(order.lines.category, 'books')).toThrow('numeric or date');
  });

  it('rejects invalid reference kinds, even for empty membership', () => {
    // @ts-expect-error collection is not a scalar field
    expect(() => isIn(order.lines, [])).toThrow('scalar query field');
    // @ts-expect-error entity is not a collection
    expect(() => within(order, eq(order.storeId, 1))).toThrow(
      'many relationship reference',
    );
  });
});
