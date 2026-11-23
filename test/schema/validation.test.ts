import { describe, expect, it } from 'vitest';
import { entity, field, FieldType } from '../../src/index.js';

describe('schema validation', () => {
  it.each(['bad.name', '', '__proto__', 'constructor'])(
    'rejects the name %s',
    (name) => {
      expect(() => entity(name, {})).toThrow();
    },
  );

  it('rejects invalid nested property names', () => {
    expect(() =>
      entity('example', { 'bad.name': field(FieldType.STRING) }),
    ).toThrow();
  });

  it('rejects malformed definitions from untyped callers', () => {
    // @ts-expect-error malformed JavaScript input
    expect(() => entity('example', { id: { kind: 'unknown' } })).toThrow();
    expect(() =>
      entity('example', {
        // @ts-expect-error malformed definitions omit the constructors and methods
        id: { kind: 'field', type: FieldType.INT, options: {} },
      }),
    ).toThrow('schema constructors');
  });

  it('rejects unsupported types and options from untyped callers', () => {
    // @ts-expect-error unknown domain type
    expect(() => field('keyword')).toThrow('Unknown field type');
    // @ts-expect-error physical indexing is not a domain field option
    expect(() => field(FieldType.TXT, { keyword: 'keyword' })).toThrow(
      'takes a type',
    );
    // @ts-expect-error option flags are boolean
    expect(() => field(FieldType.INT, { nullable: 'yes' })).toThrow(
      'takes a type',
    );
  });
});
