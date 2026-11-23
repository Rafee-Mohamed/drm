import type { Field } from './field.js';
import type { RelationshipDefinition } from './relationship.js';

/** Named property definitions belonging to an entity or contained object. */
export interface Schema {
  readonly [name: string]: Field | ObjectDefinition | RelationshipDefinition;
}

/** A structured value whose properties are defined inline. */
export interface ObjectDefinition<S extends Schema = Schema> {
  readonly kind: 'object';
  readonly fields: Readonly<S>;
}

/** Restrict names to unambiguous path segments and reject prototype-related keys. */
export function assertDomainName(name: string): void {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new Error(`Invalid domain name: ${name}`);
  }

  if (['__proto__', 'constructor', 'prototype'].includes(name)) {
    throw new Error(`Reserved domain name: ${name}`);
  }
}

/**
 * Validate constructor-created descriptors and capture the property list.
 * Descriptors are immutable and can be shared; the caller's property object is copied.
 */
export function copyFields<S extends Schema>(fields: S): Readonly<S> {
  for (const [name, definition] of Object.entries(fields)) {
    assertDomainName(name);

    if (
      !definition ||
      !['field', 'object', 'relationship'].includes(definition.kind)
    ) {
      throw new Error(`Invalid definition for ${name}`);
    }

    if (!Object.isFrozen(definition)) {
      throw new Error(`Use the schema constructors to define ${name}`);
    }
  }

  return Object.freeze({ ...fields });
}

/** Declare a contained structured value, such as an address, without entity identity. */
export function object<const S extends Schema>(fields: S): ObjectDefinition<S> {
  return Object.freeze({ kind: 'object', fields: copyFields(fields) });
}
