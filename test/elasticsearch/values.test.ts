import { describe, expect, it } from 'vitest';
import { avg, min, sum } from '../../src/index.js';
import {
  aggregateValue,
  groupValue,
} from '../../src/elasticsearch/transformer/values.js';
import { qm } from '../../examples/retail-analytics/schema.js';

describe('validated analytics values', () => {
  it('accepts missing optional and array group keys but rejects missing required scalars', () => {
    expect(groupValue(qm.line.note, null)).toBeNull();
    expect(groupValue(qm.order.tags, null)).toBeNull();
    expect(() => groupValue(qm.order.storeId, null)).toThrow('required');
  });

  it('restores native date and Boolean group keys', () => {
    expect(groupValue(qm.order.placedAt, 0)).toEqual(new Date(0));
    expect(groupValue(qm.order.cancelled, true)).toBe(true);
    expect(groupValue(qm.order.cancelled, 0)).toBe(false);
    expect(() => groupValue(qm.order.cancelled, 'true')).toThrow('boolean');
  });

  it('rejects integer overflow while preserving fractional averages and float sums', () => {
    expect(() =>
      aggregateValue(sum(qm.order.storeId), {
        sum: Number.MAX_SAFE_INTEGER + 1,
      }),
    ).toThrow('precision');
    expect(() => aggregateValue(min(qm.order.storeId), { min: 1.5 })).toThrow(
      'precision',
    );
    expect(aggregateValue(avg(qm.order.storeId), { avg: 1.5 })).toBe(1.5);
    expect(aggregateValue(sum(qm.line.price), { sum: 1.5 })).toBe(1.5);
  });
});
