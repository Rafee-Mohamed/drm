import { describe, expect, it } from 'vitest';
import { QueryBuilder, isNotIn, within } from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';
import { setupElasticsearch } from './integration-fixture.js';

const { engine } = setupElasticsearch();

describe('related fetch and metric selection consistency', () => {
  it('includes parents without descendants for an empty exclusion', async () => {
    const result = await engine.execute(
      new QueryBuilder()
        .where(isNotIn(qm.adjustment.kind, []))
        .count(qm.line)
        .fetch(qm.line)
        .build(),
    );
    const row = result.rows[0]!;

    expect(row.aggregates[0].value).toBe(5);
    expect(row.fetch.records.map((line) => line.productId).sort()).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
  });

  it('requires descendants when within wraps that same empty exclusion', async () => {
    const result = await engine.execute(
      new QueryBuilder()
        .where(
          within(
            qm.order.lines.adjustments,
            isNotIn(qm.order.lines.adjustments.kind, []),
          ),
        )
        .count(qm.line)
        .fetch(qm.line)
        .build(),
    );
    const row = result.rows[0]!;

    expect(row.aggregates[0].value).toBe(2);
    expect(row.fetch.records.map((line) => line.productId).sort()).toEqual([
      'a',
      'd',
    ]);
  });
});
