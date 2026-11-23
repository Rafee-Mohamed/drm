import { describe, expect, it } from 'vitest';
import { QueryBuilder, and, eq, not, or } from '../../src/index.js';
import { ElasticsearchCompiler } from '../../src/elasticsearch/index.js';
import { ordersMapping } from '../../examples/retail-analytics/elasticsearch.js';
import { qm } from '../../examples/retail-analytics/schema.js';

const compiler = new ElasticsearchCompiler(ordersMapping('test'));

describe('nested contributor condition boundaries', () => {
  it.each([
    or(eq(qm.order.storeId, 1), eq(qm.line.category, 'books')),
    not(and(eq(qm.order.storeId, 1), eq(qm.line.category, 'books'))),
  ])(
    'rejects mixed-scope Boolean projection during compilation',
    (condition) => {
      const query = new QueryBuilder()
        .where(condition)
        .groupBy(qm.line.category)
        .count(qm.line)
        .build();

      expect(() => compiler.compile(query)).toThrow(
        'crossing collection scopes',
      );
    },
  );

  it('retains mixed-scope Boolean conditions for root document qualification', () => {
    const query = new QueryBuilder()
      .where(or(eq(qm.order.storeId, 1), eq(qm.line.category, 'books')))
      .count(qm.order)
      .fetch(qm.order)
      .build();

    expect(() => compiler.compile(query)).not.toThrow();
  });
});
