import { describe, expect, it } from 'vitest';
import { QueryBuilder } from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';

describe('fetch limits', () => {
  it.each([0, 1, 10, Number.MAX_SAFE_INTEGER])(
    'records valid limit %s without a storage-specific ceiling',
    (size) => {
      const plan = new QueryBuilder().fetch(qm.line).limit(size).build();

      expect(plan.fetch.limit).toBe(size);
    },
  );

  it.each([-1, 1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid limit %s',
    (size) => {
      expect(() => new QueryBuilder().fetch(qm.line).limit(size)).toThrow(
        'non-negative safe integer',
      );
    },
  );

  it('requires a fetch even when a query has groups and aggregates', () => {
    const query = new QueryBuilder().groupBy(qm.line.category).count(qm.line);

    // @ts-expect-error limits do not limit groups or aggregate input
    expect(() => query.limit(10)).toThrow('fetch target');
  });

  it('permits replacing a limit on a new query branch', () => {
    const original = new QueryBuilder().fetch(qm.line).limit(1);
    const changed = original.limit(20);

    expect(original.build().fetch.limit).toBe(1);
    expect(changed.build().fetch.limit).toBe(20);
  });
});
