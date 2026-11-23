import {
  assertField,
  describe,
  type DomainReference,
  type QueryField,
} from '../../schema/reference.js';
import type { FetchTarget } from '../../query/target.js';
import {
  assertPath,
  type FieldMapping,
  type RelationshipMapping,
} from './definitions.js';

/** Copy configuration at the boundary; compilers never retain mutable entries. */
export function fieldRegistry(
  entries: readonly FieldMapping[],
  normalize: (reference: DomainReference) => DomainReference,
): ReadonlyMap<string, FieldMapping> {
  const result = new Map<string, FieldMapping>();

  for (const entry of entries) {
    assertField(entry.field);
    const field = normalize(entry.field) as QueryField;

    assertPath(entry.path);
    assertPath(entry.sourcePath ?? entry.path);
    const id = describe(field).id;

    if (result.has(id)) {
      throw new Error(`Duplicate mapping: ${id}`);
    }

    result.set(id, Object.freeze({ ...entry, field }));
  }

  return result;
}

export function relationshipRegistry(
  entries: readonly RelationshipMapping[],
  normalize: (reference: DomainReference) => DomainReference,
): ReadonlyMap<string, RelationshipMapping> {
  const result = new Map<string, RelationshipMapping>();

  for (const entry of entries) {
    const relationship = normalize(entry.relationship) as FetchTarget;
    const info = describe(relationship);

    if (info.kind !== 'entity' || info.cardinality === undefined) {
      throw new Error(
        'A relationship mapping requires a relationship reference',
      );
    }

    if (entry.nested !== (info.cardinality === 'many')) {
      throw new Error(
        'many() requires nested storage; one() requires object storage',
      );
    }

    assertPath(entry.path);

    if (result.has(info.id)) {
      throw new Error(`Duplicate mapping: ${info.id}`);
    }

    result.set(info.id, Object.freeze({ ...entry, relationship }));
  }

  return result;
}
