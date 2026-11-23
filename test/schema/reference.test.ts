import { describe as suite, expect, it } from 'vitest';
import {
  buildQueryModel,
  describe,
  entity,
  field,
  FieldType,
  object,
  many,
  referenceMetadata,
} from '../../src/index.js';
import { order, orderSchema } from '../../examples/retail-analytics/schema.js';

suite('query references', () => {
  it('distinguishes entities, contained objects, and scalar fields', () => {
    expect(describe(order).kind).toBe('entity');
    expect(describe(order.customer).kind).toBe('entity');
    expect(describe(order.customer.address).kind).toBe('object');
    expect(describe(order.lines).kind).toBe('entity');
    expect(describe(order.lines).cardinality).toBe('many');
    expect(describe(order.lines.price).kind).toBe('field');
  });

  it('retains an expressive domain path and collection ancestry', () => {
    const info = describe(order.lines.adjustments.amount);

    expect(info.id).toBe('order.lines.adjustments.amount');
    expect(info.path).toEqual(['order', 'lines', 'adjustments', 'amount']);
    expect(info.collections).toEqual([
      'order.lines',
      'order.lines.adjustments',
    ]);
  });

  it('does not treat an ordinary object as a collection scope', () => {
    expect(describe(order.customer.id).collections).toEqual([]);
    expect(describe(order.customer.properties.value).collections).toEqual([
      'order.customer.properties',
    ]);
  });

  it('does not reserve domain properties for internal metadata', () => {
    const model = buildQueryModel(
      entity('example', {
        kind: field(FieldType.STRING),
        path: field(FieldType.STRING),
        values: many(entity('value', { name: field(FieldType.STRING) })),
      }),
    );

    expect(describe(model.kind).id).toBe('example.kind');
    expect(describe(model.path).id).toBe('example.path');
    expect(describe(model.values.name).id).toBe('example.values.name');
  });

  it('distinguishes models even if their names and fields are identical', () => {
    const another = buildQueryModel(orderSchema);

    expect(describe(order).owner).not.toBe(describe(another).owner);
    expect(describe(order.lines.price).owner).toBe(describe(order).owner);
  });

  it('captures the schema and freezes references without circular parents', () => {
    expect(order[referenceMetadata].definition).toBe(orderSchema);
    expect(Object.isFrozen(order.lines.adjustments)).toBe(true);
    expect(Object.isFrozen(describe(order.lines.price).path)).toBe(true);
    expect(() => JSON.stringify(order)).not.toThrow();
  });

  it('retains primitive array, nullable, and optional declarations', () => {
    expect(order.tags[referenceMetadata].array).toBe(true);
    expect(order.lines.rating[referenceMetadata].nullable).toBe(true);
    expect(order.lines.note[referenceMetadata].optional).toBe(true);
  });

  it('copies schema entries so callers cannot replace an existing field', () => {
    const fields = { id: field(FieldType.STRING) };
    const definition = entity('example', fields);

    fields.id = field(FieldType.STRING);
    expect(definition.fields.id).not.toBe(fields.id);
    expect(Object.isFrozen(definition.fields)).toBe(true);
  });

  it('keeps schema constructors free of storage configuration', () => {
    const definition = object({ id: field(FieldType.INT) });

    expect(definition).toMatchObject({
      kind: 'object',
      fields: {
        id: { kind: 'field', type: 'integer', array: false, options: {} },
      },
    });
  });
});
