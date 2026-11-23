import { describe, expect, it } from 'vitest';
import { QueryBuilder } from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';

describe('building a query', () => {
  it('keeps intermediate stages on the builder and produces plain query data', () => {
    const builder = new QueryBuilder().fetch(qm.line);
    const query = builder.build();

    expect(builder).toBeInstanceOf(QueryBuilder);
    expect(query).not.toBeInstanceOf(QueryBuilder);
    expect(Object.getPrototypeOf(query)).toBe(Object.prototype);
    expect(Object.keys(query)).toEqual(['groups', 'aggregates', 'fetch']);
    expect(query.fetch.target).toBe(qm.line);
    expect(Object.isFrozen(query)).toBe(true);

    for (const method of ['where', 'groupBy', 'select', 'fetch', 'build']) {
      expect(typeof Reflect.get(query, method)).not.toBe('function');
    }
  });

  it('can build repeatedly without changing or consuming the builder', () => {
    const builder = new QueryBuilder().count(qm.line);
    const first = builder.build();
    const second = builder.build();
    const extended = builder.groupBy(qm.line.category).build();

    expect(first).toEqual(second);
    expect(first.groups).toHaveLength(0);
    expect(extended.groups).toHaveLength(1);
    expect(extended.aggregates).toEqual(first.aggregates);
  });
});
