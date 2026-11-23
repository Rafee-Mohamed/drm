import { describe, expect, it } from 'vitest';
import * as queries from '../../examples/retail-analytics/queries.js';
import { setupElasticsearch } from './integration-fixture.js';

const { engine } = setupElasticsearch();

describe('documented retail example answers', () => {
  it('calculates active demand from order/line/unit counts', async () => {
    const result = await engine.execute(queries.activeDemand);

    expect(
      result.rows.map((row) => [
        row.groups.map((group) => group.value),
        row.aggregates.map((aggregate) => aggregate.value),
      ]),
    ).toEqual([
      [
        ['books', 1],
        [1, 1, 2, 10],
      ],
      [
        ['home', 1],
        [1, 1, 1, 20],
      ],
      [
        ['home', 2],
        [1, 1, 1, 50],
      ],
    ]);
  });

  it('calculates captured-region unit totals without treating channel as region', async () => {
    const result = await engine.execute(queries.unitsByRegion);

    expect(
      result.rows.map((row) => [
        row.groups[0].value,
        row.aggregates.map((aggregate) => aggregate.value),
      ]),
    ).toEqual([
      ['north', [2, 4]],
      ['south', [1, 2]],
    ]);
  });

  it('audits adjustments against the correct parent lines', async () => {
    const result = await engine.execute(queries.adjustmentAudit);

    expect(
      result.rows.map((row) => [
        row.groups.map((group) => group.value),
        row.aggregates.map((aggregate) => aggregate.value),
        row.fetch.records.map((line) => line.productId),
      ]),
    ).toEqual([
      [['discount', 'books'], [1, 10, -1], ['a']],
      [['fee', 'books'], [1, 40, 2], ['d']],
    ]);
  });

  it('fetches book lines and loyalty-qualified full orders', async () => {
    const books = await engine.execute(queries.bookLines);
    const gold = await engine.execute(queries.goldCustomerOrders);

    expect(
      books.rows[0]!.fetch.records.map((line) => line.productId).sort(),
    ).toEqual(['a', 'c', 'd']);
    expect(gold.rows[0]!.fetch.records.map((order) => order.id)).toEqual([
      'one',
    ]);
  });
});
