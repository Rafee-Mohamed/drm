import { describe, expect, it } from 'vitest';
import { QueryBuilder, and, eq, not, within } from '../../src/index.js';
import {
  ElasticsearchCompiler,
  ElasticsearchMapping,
} from '../../src/elasticsearch/index.js';
import { ordersMapping } from '../../examples/retail-analytics/elasticsearch.js';
import { qm } from '../../examples/retail-analytics/schema.js';

const mapping = ordersMapping('orders');
const compiler = new ElasticsearchCompiler(mapping);

function filter(condition: Parameters<QueryBuilder['where']>[0]) {
  return compiler
    .compile(new QueryBuilder().where(condition).count(qm.order).build())
    .request.metrics[0]!.search([]).query;
}

describe('Elasticsearch compilation', () => {
  it('uses mapped field names in native search templates', () => {
    const query = new QueryBuilder()
      .where(eq(qm.order.storeId, 1))
      .fetch(qm.order)
      .limit(2)
      .build();
    const compiled = compiler.compile(query);

    expect(compiled.query).toBe(query);
    expect(compiled.request.index).toBe('orders');
    expect(compiled.request.fetch!.limit).toBe(2);
    expect(compiled.request.fetch!.search([]).query).toHaveProperty(
      'bool.filter.0.term.store_id',
      1,
    );
  });

  it('correlates predicates only when enclosed by within()', () => {
    const predicate = and(
      eq(qm.order.lines.category, 'books'),
      eq(qm.order.lines.rating, 2),
    );
    const independent = filter(predicate);
    const correlated = filter(within(qm.order.lines, predicate));

    expect(independent).toHaveProperty(
      'bool.filter.0.bool.filter.0.nested.path',
      'items',
    );
    expect(correlated).toHaveProperty('bool.filter.0.nested.path', 'items');
  });

  it('negates a complete nested condition outside its scope', () => {
    expect(
      filter(not(within(qm.order.lines, eq(qm.order.lines.rating, 2)))),
    ).toHaveProperty('bool.filter.0.bool.must_not.0.nested.path', 'items');
  });

  it('compiles related metrics, independent entries, and unlimited fetch', () => {
    const result = compiler.compile(
      new QueryBuilder()
        .groupBy(qm.line.rating)
        .sum(qm.line.price)
        .fetch(qm.line)
        .build(),
    );

    expect(result.request.groups[0]!.path).toEqual([
      'scope_0',
      'selection_0',
      'value',
    ]);
    expect(result.request.metrics[0]!.search([]).aggs).toHaveProperty(
      'scope_0.nested.path',
      'items',
    );
    expect(result.request.fetch!.limit).toBeUndefined();
  });

  it('copies configuration and validates physical paths', () => {
    const fields = [{ field: qm.order.storeId, path: 'store_id' }];
    const copied = new ElasticsearchMapping({
      index: 'test',
      document: qm.order,
      fields,
    });

    fields[0]!.path = 'wrong';

    expect(copied.field(qm.order.storeId)).toBe('store_id');
    expect(
      () =>
        new ElasticsearchMapping({
          index: 'test',
          document: qm.order,
          fields: [{ field: qm.order.storeId, path: '__proto__.id' }],
        }),
    ).toThrow('Reserved');
    expect(() => new ElasticsearchCompiler(mapping, { pageSize: 0 })).toThrow(
      'pageSize',
    );
  });

  it('normalizes mapped fields supplied through independent entry points', () => {
    const alias = new ElasticsearchMapping({
      index: 'test',
      document: qm.order,
      entryPoints: [{ entity: qm.line, through: qm.order.lines }],
      relationships: [
        { relationship: qm.order.lines, path: 'items', nested: true },
      ],
      fields: [{ field: qm.line.price, path: 'items.price' }],
    });

    expect(alias.field(qm.order.lines.price)).toBe('items.price');
    expect(alias.field(qm.line.price)).toBe('items.price');
  });

  it('requires nested storage for a many relationship', () => {
    expect(
      () =>
        new ElasticsearchMapping({
          index: 'test',
          document: qm.order,
          fields: [],
          relationships: [
            { relationship: qm.order.lines, path: 'items', nested: false },
          ],
        }),
    ).toThrow('many()');
  });

  it('rejects string-array counts that could lose repeated elements in the index', () => {
    const query = new QueryBuilder().count(qm.order.tags).build();

    expect(() => compiler.compile(query)).toThrow('String-array counts');
  });
});
