import { describe, expect, it } from 'vitest';
import {
  array,
  buildQueryModel,
  count,
  entity,
  eq,
  field,
  FieldType,
  group,
  QueryBuilder,
  within,
  and,
} from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';

describe('query validation', () => {
  it('rejects a second where clause at runtime too', () => {
    const query = new QueryBuilder().where(eq(qm.line.category, 'books'));

    // @ts-expect-error where is a single clause
    expect(() => query.where(eq(qm.line.price, 10))).toThrow(
      'only be called once',
    );
  });

  it('rejects a second fetch target', () => {
    const query = new QueryBuilder().fetch(qm.order);

    // @ts-expect-error fetching is a single clause
    expect(() => query.fetch(qm.line)).toThrow('one target');
  });

  it('rejects an incomplete plan', () => {
    // @ts-expect-error no result operation
    expect(() => new QueryBuilder().build()).toThrow('Choose groups');
    // @ts-expect-error filtering alone does not say what to return
    expect(() => new QueryBuilder().where(and()).build()).toThrow(
      'Choose groups',
    );
  });

  it('rejects statically and dynamically empty expression calls', () => {
    // @ts-expect-error groupBy requires input
    expect(() => new QueryBuilder().groupBy()).toThrow('at least one field');
    // @ts-expect-error select requires input
    expect(() => new QueryBuilder().select()).toThrow('at least one aggregate');
    const groups: (typeof qm.line.price)[] = [];

    expect(() => new QueryBuilder().groupBy(...groups)).toThrow(
      'at least one field',
    );
  });

  it('rejects scalar and object fetch targets', () => {
    // @ts-expect-error a field is not an entity
    expect(() => new QueryBuilder().fetch(qm.line.price)).toThrow(
      'entity reference',
    );
    // @ts-expect-error contained objects are not entities
    expect(() => new QueryBuilder().fetch(qm.customer.address)).toThrow(
      'entity reference',
    );
  });

  it('rejects incompatible aggregate inputs from JavaScript callers', () => {
    // @ts-expect-error strings are not numeric
    expect(() => new QueryBuilder().sum(qm.line.category)).toThrow(
      'numeric field',
    );
    // @ts-expect-error entity objects are not scalar values
    expect(() => new QueryBuilder().avg(qm.line)).toThrow('numeric field');
    // @ts-expect-error count must identify what is counted
    expect(() => new QueryBuilder().count()).toThrow('query reference');
    // @ts-expect-error grouping requires a scalar field
    expect(() => group(qm.line)).toThrow('scalar query field');
  });

  it('rejects duplicate groups, calculations, and aliases', () => {
    expect(() =>
      new QueryBuilder().groupBy(qm.line.price).groupBy(qm.line.price),
    ).toThrow('Duplicate group');
    expect(() => new QueryBuilder().count(qm.line).count(qm.line)).toThrow(
      'Duplicate aggregate',
    );
    expect(() =>
      new QueryBuilder()
        .groupBy(group(qm.line.category, { as: 'same' }))
        .count(qm.line.rating, { as: 'same' }),
    ).toThrow('Duplicate alias');
  });

  it.each(['', 'contains spaces', '__proto__', '9alias'])(
    'rejects invalid alias %s',
    (alias) => {
      expect(() => count(qm.line, { as: alias })).toThrow('alias');
    },
  );

  it('allows an entity and any of its primitive values to be counted', () => {
    const model = buildQueryModel(
      entity('example', {
        enabled: field(FieldType.BOOL),
        tags: array(FieldType.STRING),
      }),
    );

    expect(
      new QueryBuilder()
        .count(model)
        .count(model.enabled)
        .count(model.tags)
        .build().aggregates,
    ).toHaveLength(3);
  });

  it('rejects references from another model even when domain names match', () => {
    const other = buildQueryModel(
      entity('line', { price: field(FieldType.FLOAT) }),
    );

    expect(() =>
      new QueryBuilder().where(eq(other.price, 1)).count(qm.line),
    ).toThrow('one domain');
    expect(() =>
      new QueryBuilder().groupBy(other.price).fetch(qm.line),
    ).toThrow('one domain');
    expect(() =>
      new QueryBuilder().count(other.price).sum(qm.line.price),
    ).toThrow('one domain');
    expect(() =>
      new QueryBuilder().where(within(qm.order.lines, and())).fetch(other),
    ).toThrow('one domain');
  });
});
