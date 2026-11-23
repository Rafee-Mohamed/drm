import { assertEntity, type EntityDefinition } from './entity.js';
import type { FieldOptions } from './field.js';

export type Cardinality = 'one' | 'many';
/** A callback permits references to entities declared later, including cycles. */
export type EntityTarget<T extends EntityDefinition> = T | (() => T);

/**
 * A property linking one entity to another.
 * @typeParam T - Related entity definition.
 * @typeParam C - One related value or an array of related values.
 * @typeParam O - Whether the relationship may be null or absent.
 */
export interface RelationshipDefinition<
  T extends EntityDefinition = EntityDefinition,
  C extends Cardinality = Cardinality,
  O extends FieldOptions = FieldOptions,
> {
  readonly kind: 'relationship';
  readonly cardinality: C;
  readonly options: Readonly<O>;
  /** Resolve and cache the target on first traversal. */
  resolve(): T;
  nullable(): RelationshipDefinition<T, C, O & { nullable: true }>;
  optional(): RelationshipDefinition<T, C, O & { optional: true }>;
}

function relationship<
  T extends EntityDefinition,
  C extends Cardinality,
  O extends FieldOptions,
>(
  target: EntityTarget<T>,
  cardinality: C,
  options: O,
): RelationshipDefinition<T, C, O> {
  // Cache the callback result so every traversal uses the same entity definition.
  let resolved: T | undefined;

  function resolve(): T {
    if (resolved === undefined) {
      const value = typeof target === 'function' ? target() : target;

      assertEntity(value);
      resolved = value;
    }

    return resolved;
  }

  if (typeof target !== 'function') {
    assertEntity(target);
  }

  return Object.freeze({
    kind: 'relationship',
    cardinality,
    options: Object.freeze({ ...options }),
    resolve,
    nullable() {
      return relationship(resolve, cardinality, { ...options, nullable: true });
    },
    optional() {
      return relationship(resolve, cardinality, { ...options, optional: true });
    },
  });
}

/** Declare a relationship holding one related entity value. */
export function one<T extends EntityDefinition>(
  target: EntityTarget<T>,
): RelationshipDefinition<T, 'one', {}> {
  return relationship(target, 'one', {});
}

/** Declare a relationship holding an array of related entity values. */
export function many<T extends EntityDefinition>(
  target: EntityTarget<T>,
): RelationshipDefinition<T, 'many', {}> {
  return relationship(target, 'many', {});
}
