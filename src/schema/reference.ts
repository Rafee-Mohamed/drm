import type { FieldType } from './field-type.js';
import type { Field } from './field.js';
import type { AbsentParent, FieldReference } from './query-presence.js';
import type { EntityDefinition } from './entity.js';
import type { Cardinality, RelationshipDefinition } from './relationship.js';
import type { ObjectDefinition, Schema } from './structure.js';

// The symbol prevents metadata from occupying ordinary domain properties such
// as "kind", "path", or "name" on a collection or entity reference.
export const referenceMetadata: unique symbol = Symbol('reference');
declare const operandType: unique symbol;

/** One relationship traversal along a reference path. */
export interface RelationshipStep {
  readonly path: string;
  readonly from: string;
  readonly to: string;
  readonly cardinality: Cardinality;
}

/** Identity and traversal information attached to every query reference. */
export interface ReferenceInfo {
  readonly kind: 'field' | 'object' | 'entity';
  /** Name of the entity reached at this point in the traversal. */
  readonly entity: string;
  /** Entity through which this particular path was entered. */
  readonly origin: string;
  /** Domain property segments, including the entry entity name. */
  readonly path: readonly string[];
  /** Dot-joined path used for comparison and error messages. */
  readonly id: string;
  /** Paths of all many() relationships traversed to reach this reference. */
  readonly collections: readonly string[];
  /** Relationship steps in traversal order, including one() and many(). */
  readonly relationships: readonly RelationshipStep[];
  /** Shared identity of the buildQueryModel() call that created this reference. */
  readonly owner: symbol;
}

/**
 * A field reference used to build conditions, groups, and aggregates.
 * @typeParam T - Accepted comparison operand, including null when permitted.
 * @typeParam K - Primitive kind used to restrict operations such as numeric sums.
 */
export interface QueryField<T = unknown, K extends FieldType = FieldType> {
  readonly [referenceMetadata]: ReferenceInfo & {
    readonly kind: 'field';
    readonly type: K;
    readonly array: boolean;
    readonly nullable: boolean;
    readonly optional: boolean;
  };
  // Type-only marker: carries the operand type through inference without storing
  // a sample value on the runtime reference.
  readonly [operandType]: T;
}

/** Extract the comparison operand type carried by a query field. */
export type FieldValue<F extends QueryField> =
  F extends QueryField<infer V> ? V : never;

/**
 * Turn schema properties into navigable references. Fields become QueryField,
 * relationships expose the target entity's properties, and objects recurse.
 * @typeParam S - Property schema to expose as a query API.
 * @typeParam P - Whether an ancestor may be absent; propagates to child operands.
 */
export type QueryModel<S extends Schema, P extends boolean = false> = {
  readonly [K in keyof S]: S[K] extends Field<infer T, infer O, infer A>
    ? FieldReference<T, O, A, P>
    : S[K] extends RelationshipDefinition<infer T, infer C, infer O>
      ? RelatedEntity<T, C, O, P>
      : S[K] extends ObjectDefinition<infer C>
        ? QueryModel<C, P> & ObjectReference
        : never;
};

/** D retains the exact entity definition needed to infer fetched data. */
export interface EntityReferenceInfo<
  D extends EntityDefinition = EntityDefinition,
> extends ReferenceInfo {
  readonly kind: 'entity';
  readonly definition: D;
  readonly cardinality: Cardinality | undefined;
  readonly nullable: boolean;
  readonly optional: boolean;
}

/** A many() traversal; accepted by within() to scope a condition to one element. */
export interface ManyReference {
  readonly [referenceMetadata]: EntityReferenceInfo & {
    readonly cardinality: 'many';
  };
}

/** Combine target properties with the cardinality and presence of this route. */
type RelatedEntity<
  T extends EntityDefinition,
  C extends Cardinality,
  O,
  P extends boolean,
> =
  T extends EntityDefinition<infer S>
    ? QueryModel<S, AbsentParent<O, P>> & {
        readonly [referenceMetadata]: EntityReferenceInfo<T> & {
          readonly cardinality: C;
          readonly nullable: O extends { nullable: true } ? true : false;
          readonly optional: O extends { optional: true } ? true : false;
        };
      }
    : never;

export interface ObjectReference {
  readonly [referenceMetadata]: ReferenceInfo & {
    readonly kind: 'object';
  };
}

/** An entity entry point with typed access to every property in S. */
export type EntityReference<S extends Schema = Schema> = QueryModel<S> & {
  readonly [referenceMetadata]: EntityReferenceInfo<EntityDefinition<S>>;
};

export type DomainReference = {
  readonly [referenceMetadata]: ReferenceInfo;
};

/** Read the identity and traversal metadata carried by a query reference. */
export function describe<R extends DomainReference>(
  reference: R,
): R[typeof referenceMetadata] {
  const info = reference?.[referenceMetadata];

  if (!info) {
    throw new Error('Expected a domain query reference');
  }

  return info;
}

export function assertField(value: QueryField): void {
  if (describe(value).kind !== 'field') {
    throw new Error('Expected a scalar query field');
  }
}
