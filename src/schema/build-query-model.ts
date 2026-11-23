import {
  referenceMetadata,
  type ReferenceInfo,
  type RelationshipStep,
} from './reference.js';
import type { EntityDefinition } from './entity.js';
import type { RelationshipDefinition } from './relationship.js';
import type { Schema } from './structure.js';

/** Traversal state carried while constructing a reference and its child fields. */
export interface BuildContext {
  readonly entity: string;
  readonly origin: string;
  readonly path: readonly string[];
  readonly collections: readonly string[];
  readonly relationships: readonly RelationshipStep[];
  readonly owner: symbol;
  readonly absent?: boolean;
}

// Freeze route arrays separately: a frozen metadata object alone would still
// allow mutation of the path used by scope validation and duplicate detection.
function identity(
  kind: ReferenceInfo['kind'],
  context: BuildContext,
): ReferenceInfo {
  return Object.freeze({
    ...context,
    kind,
    path: Object.freeze([...context.path]),
    id: context.path.join('.'),
    collections: Object.freeze([...context.collections]),
    relationships: Object.freeze([...context.relationships]),
  });
}

/** Extend the route and record whether it introduces a collection scope. */
function relationshipContext(
  definition: RelationshipDefinition,
  target: EntityDefinition,
  context: BuildContext,
): BuildContext {
  const path = context.path.join('.');
  const step = Object.freeze({
    path,
    from: context.entity,
    to: target.name,
    cardinality: definition.cardinality,
  });

  return {
    ...context,
    entity: target.name,
    absent:
      context.absent ||
      definition.options.optional ||
      definition.options.nullable ||
      false,
    relationships: [...context.relationships, step],
    collections:
      definition.cardinality === 'many'
        ? [...context.collections, path]
        : context.collections,
  };
}

function addRelationship(
  result: Record<string, unknown>,
  name: string,
  definition: RelationshipDefinition,
  context: BuildContext,
): void {
  let reference: Record<string | symbol, unknown> | undefined;

  // Build only the route the caller actually follows. Eager recursion would
  // never finish for relationships such as employee.manager.manager.
  Object.defineProperty(result, name, {
    enumerable: true,
    get() {
      if (reference === undefined) {
        const target = definition.resolve();
        const next = relationshipContext(definition, target, context);

        reference = buildEntityReference(target, next, definition);
      }

      return reference;
    },
  });
}

function buildFields(
  schema: Schema,
  context: BuildContext,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const [name, definition] of Object.entries(schema)) {
    const child = { ...context, path: [...context.path, name] };

    if (definition.kind === 'field') {
      result[name] = Object.freeze({
        [referenceMetadata]: Object.freeze({
          ...identity('field', child),
          type: definition.type,
          array: definition.array,
          nullable:
            (definition.options.nullable ?? false) || (context.absent ?? false),
          optional:
            (definition.options.optional ?? false) || (context.absent ?? false),
        }),
      });
    } else if (definition.kind === 'relationship') {
      addRelationship(result, name, definition, child);
    } else {
      const contained = buildFields(definition.fields, child);

      Object.defineProperty(contained, referenceMetadata, {
        value: identity('object', child),
      });
      result[name] = Object.freeze(contained);
    }
  }

  return result;
}

/**
 * Construct one navigable entity reference using the accumulated route metadata.
 * Scalar and contained-object properties are built now; relationships are lazy
 * getters so recursive entity graphs do not cause infinite construction.
 */
export function buildEntityReference(
  definition: EntityDefinition,
  context: BuildContext,
  relationship?: RelationshipDefinition,
): Record<string | symbol, unknown> {
  const result: Record<string | symbol, unknown> = buildFields(
    definition.fields,
    context,
  );

  result[referenceMetadata] = Object.freeze({
    ...identity('entity', context),
    definition,
    cardinality: relationship?.cardinality,
    nullable: relationship?.options.nullable ?? false,
    optional: relationship?.options.optional ?? false,
  });

  return Object.freeze(result);
}
