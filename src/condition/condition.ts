import type { ManyReference, QueryField } from '../schema/reference.js';

/** Captured scalar operand; Date inputs are stored as ISO strings. */
export type ConditionValue = string | number | boolean | null;

export type ComparisonOperator = 'eq' | 'not_eq' | 'gt' | 'gte' | 'lt' | 'lte';

/** Compare a field operand to one captured scalar value. */
export interface ComparisonCondition {
  readonly kind: 'comparison';
  readonly op: ComparisonOperator;
  readonly field: QueryField;
  readonly value: ConditionValue;
}

/** Test whether a field operand belongs to the supplied set of values. */
export interface MembershipCondition {
  readonly kind: 'membership';
  readonly op: 'in' | 'not_in';
  readonly field: QueryField;
  readonly values: readonly ConditionValue[];
}

/** Test for a null or non-null field value. */
export interface PresenceCondition {
  readonly kind: 'presence';
  readonly op: 'is_null' | 'is_not_null';
  readonly field: QueryField;
}

/** Parenthesized AND or OR group; child expressions retain their order. */
export interface LogicalCondition {
  readonly kind: 'logical';
  readonly op: 'and' | 'or';
  readonly conditions: readonly Condition[];
}

/** Negate the entire enclosed expression, including any relationship scope. */
export interface NegatedCondition {
  readonly kind: 'not';
  readonly condition: Condition;
}

/** Require one element of a many() relationship to satisfy the entire subtree. */
export interface CollectionCondition {
  readonly kind: 'collection';
  readonly collection: ManyReference;
  readonly condition: Condition;
}

/**
 * Boolean expression tree consumed by query validation and compilation.
 * Logical nodes preserve parentheses; collection nodes require one element of
 * a many() relationship to satisfy their enclosed condition.
 */
export type Condition =
  | ComparisonCondition
  | MembershipCondition
  | PresenceCondition
  | LogicalCondition
  | NegatedCondition
  | CollectionCondition;
