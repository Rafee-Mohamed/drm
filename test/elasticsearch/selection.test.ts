import { describe, expect, it } from 'vitest';
import { eq, isNotIn, within } from '../../src/index.js';
import { SourceEvaluator } from '../../src/elasticsearch/plan/source-evaluator.js';
import { SourceSelector } from '../../src/elasticsearch/plan/source-selector.js';
import { ordersMapping } from '../../examples/retail-analytics/elasticsearch.js';
import { documents } from '../../examples/retail-analytics/data.js';
import { qm } from '../../examples/retail-analytics/schema.js';

const mapping = ordersMapping('test');
const evaluator = new SourceEvaluator(mapping);
const frame = { source: documents[0]!, prefix: '' };

describe('source selection agrees with indexed query semantics', () => {
  it('keeps empty exclusion true even when a descendant collection is empty', () => {
    const selector = new SourceSelector(
      mapping,
      isNotIn(qm.adjustment.kind, []),
      qm.line,
    );

    expect(selector.select(documents[0], [])).toHaveLength(2);
  });

  it('still requires a related element when an empty exclusion is inside within', () => {
    const selector = new SourceSelector(
      mapping,
      within(
        qm.order.lines.adjustments,
        isNotIn(qm.order.lines.adjustments.kind, []),
      ),
      qm.line,
    );

    expect(selector.select(documents[0], [])).toHaveLength(1);
  });

  it('matches numeric Elasticsearch boolean keys against source booleans', () => {
    expect(evaluator.bound(qm.order.cancelled, 0, frame)).toBe(true);
    expect(evaluator.bound(qm.order.cancelled, 1, frame)).toBe(false);
  });

  it('rejects source values incompatible with the declared field type', () => {
    const malformed = {
      source: { ...frame.source, store_id: '1' },
      prefix: '',
    };

    expect(() => evaluator.matches(eq(qm.order.storeId, 1), malformed)).toThrow(
      'number',
    );
  });
});
