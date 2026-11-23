import { describe as suite, expect, it } from 'vitest';
import {
  buildQueryModel,
  describe,
  entity,
  eq,
  field,
  FieldType,
  many,
  one,
  referenceMetadata,
  within,
} from '../../src/index.js';
import {
  lineSchema,
  orderSchema,
  qm,
} from '../../examples/retail-analytics/schema.js';

suite('entity relationships', () => {
  it('makes direct and related access point to the same entity definition', () => {
    expect(qm.line[referenceMetadata].definition).toBe(lineSchema);
    expect(qm.order.lines[referenceMetadata].definition).toBe(lineSchema);
    expect(describe(qm.line.price).entity).toBe('line');
    expect(describe(qm.order.lines.price).entity).toBe('line');
  });

  it('retains the route independently of the entity reached', () => {
    const direct = describe(qm.line.adjustments.amount);
    const related = describe(qm.order.lines.adjustments.amount);

    expect(direct.origin).toBe('line');
    expect(related.origin).toBe('order');
    expect(direct.entity).toBe('adjustment');
    expect(related.entity).toBe('adjustment');
    expect(related.relationships).toEqual([
      { path: 'order.lines', from: 'order', to: 'line', cardinality: 'many' },
      {
        path: 'order.lines.adjustments',
        from: 'line',
        to: 'adjustment',
        cardinality: 'many',
      },
    ]);
  });

  it('registers entities together without choosing a primary entity', () => {
    expect(describe(qm.order).owner).toBe(describe(qm.line).owner);
    expect(describe(qm.line).owner).toBe(describe(qm.adjustment).owner);
    expect(describe(qm.line).cardinality).toBeUndefined();
    expect(describe(qm.order).cardinality).toBeUndefined();
    expect(describe(qm.order.lines).cardinality).toBe('many');
  });

  it('retains one relationships without introducing a collection scope', () => {
    expect(describe(qm.order.customer).cardinality).toBe('one');
    expect(describe(qm.order.customer.id).collections).toEqual([]);
  });

  it('reuses a relationship reference once traversed', () => {
    expect(qm.order.lines).toBe(qm.order.lines);
    expect(qm.order.lines.adjustments).toBe(qm.order.lines.adjustments);
  });

  it('defers forward target resolution until a relationship is traversed', () => {
    let calls = 0;
    const definition = entity('basket', {
      lines: many(() => {
        calls++;

        return lineSchema;
      }),
    });
    const model = buildQueryModel(definition);

    expect(calls).toBe(0);
    expect(describe(model.lines.price).entity).toBe('line');
    expect(model.lines).toBe(model.lines);
    expect(calls).toBe(1);
  });

  it('retains relationship presence flags without modifying the shared target', () => {
    const relation = one(lineSchema);
    const optional = relation.optional().nullable();

    expect(relation.options).toEqual({});
    expect(optional.options).toEqual({ optional: true, nullable: true });
    expect(optional.resolve()).toBe(lineSchema);
    expect(
      buildQueryModel(entity('example', { line: optional })).line[
        referenceMetadata
      ],
    ).toMatchObject({ nullable: true, optional: true });
  });

  it('accepts within on a many relationship, independently of storage', () => {
    const condition = within(
      qm.order.lines,
      eq(qm.order.lines.category, 'books'),
    );

    expect(condition.collection).toBe(qm.order.lines);
  });

  it('rejects entity definitions accidentally used as property definitions', () => {
    // @ts-expect-error properties refer to entities through one() or many()
    expect(() => entity('example', { line: lineSchema })).toThrow(
      'Invalid definition',
    );
  });

  it('rejects invalid relationship targets', () => {
    // @ts-expect-error many() requires an entity, not primitive values
    expect(() => many(FieldType.STRING)).toThrow('Expected an entity');
    // @ts-expect-error a lazy relationship must also resolve to an entity
    const invalid = many(() => field(FieldType.INT));

    expect(() => invalid.resolve()).toThrow('Expected an entity');
  });

  it('rejects conflicting registered entity names', () => {
    const otherOrder = entity('order', { differentId: field(FieldType.INT) });

    expect(() =>
      buildQueryModel({ first: orderSchema, second: otherOrder }),
    ).toThrow('Conflicting entity');
  });
});
