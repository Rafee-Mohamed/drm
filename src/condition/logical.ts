import { describe, type ManyReference } from '../schema/reference.js';
import type {
  CollectionCondition,
  Condition,
  LogicalCondition,
  NegatedCondition,
} from './condition.js';

/** Empty AND is true. Preserve the node rather than removing logical groups. */
export function and(...conditions: Condition[]): LogicalCondition {
  return Object.freeze({
    kind: 'logical',
    op: 'and',
    conditions: Object.freeze([...conditions]),
  });
}

/** Empty OR is false. Children remain grouped in their original order. */
export function or(...conditions: Condition[]): LogicalCondition {
  return Object.freeze({
    kind: 'logical',
    op: 'or',
    conditions: Object.freeze([...conditions]),
  });
}

/** Negate the whole condition, retaining its internal grouping. */
export function not(condition: Condition): NegatedCondition {
  return Object.freeze({ kind: 'not', condition });
}

/**
 * One collection element must satisfy the enclosed condition. Separate within()
 * nodes may match different elements; not(within(...)) means no element matches.
 */
export function within(
  collection: ManyReference,
  condition: Condition,
): CollectionCondition {
  const info = describe(collection);

  if (info.kind !== 'entity' || info.cardinality !== 'many') {
    throw new Error('within() requires a many relationship reference');
  }

  return Object.freeze({ kind: 'collection', collection, condition });
}
