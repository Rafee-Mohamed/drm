import { assertDomainName, copyFields, type Schema } from './structure.js';

/** Named entity and its property definitions. S preserves the exact property types. */
export interface EntityDefinition<S extends Schema = Schema> {
  readonly kind: 'entity';
  readonly name: string;
  readonly fields: Readonly<S>;
}

/** Declare a reusable domain entity that can be referenced by one() or many(). */
export function entity<const S extends Schema>(
  name: string,
  fields: S,
): EntityDefinition<S> {
  assertDomainName(name);

  return Object.freeze({ kind: 'entity', name, fields: copyFields(fields) });
}

export function assertEntity(value: EntityDefinition): void {
  if (!value || value.kind !== 'entity' || !Object.isFrozen(value)) {
    throw new Error('Expected an entity created with entity()');
  }
}
