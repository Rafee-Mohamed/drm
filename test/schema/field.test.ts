import { describe, expect, it } from 'vitest';
import { array, field, FieldType } from '../../src/index.js';

describe('field declarations', () => {
  it('declares primitive arrays directly', () => {
    const tags = array(FieldType.STRING);

    expect(tags.kind).toBe('field');
    expect(tags.type).toBe(FieldType.STRING);
    expect(tags.array).toBe(true);
    expect(field(FieldType.STRING).array).toBe(false);
  });

  it('does not modify a field when deriving a nullable or optional version', () => {
    const base = field(FieldType.INT);
    const nullable = base.nullable();
    const optional = base.optional();

    expect(base.options).toEqual({});
    expect(nullable.options).toEqual({ nullable: true });
    expect(optional.options).toEqual({ optional: true });
    expect(base).not.toBe(nullable);
    expect(base).not.toBe(optional);
    expect(Object.isFrozen(nullable.options)).toBe(true);
  });

  it('makes modifier order irrelevant', () => {
    const first = field(FieldType.FLOAT).nullable().optional();
    const second = field(FieldType.FLOAT).optional().nullable();

    expect(first.options).toEqual(second.options);
    expect(first.options).toEqual({ nullable: true, optional: true });
  });

  it('applies presence modifiers to the array itself', () => {
    const notes = array(FieldType.STRING).nullable().optional();

    expect(notes.array).toBe(true);
    expect(notes.options).toEqual({ nullable: true, optional: true });
  });
});
