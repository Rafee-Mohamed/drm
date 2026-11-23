import type { Condition } from '../condition/condition.js';
import type { Model } from '../schema/model.js';
import { referenceMetadata } from '../schema/reference.js';
import type { AggregateExpression } from './aggregate.js';
import type { GroupExpression } from './group.js';
import type { FetchTarget } from './target.js';

/** Entity data to return, together with its optional record limit. */
export interface FetchExpression<T extends FetchTarget = FetchTarget> {
  readonly target: T;
  /** Returned entities, per final group when grouped. Never an aggregate limit. */
  readonly limit?: number;
}

/** Infer the data shape of a fetch target, including related and optional fields. */
export type FetchedEntity<T extends FetchTarget> = Model<
  T[typeof referenceMetadata]['definition']
>;

/**
 * Immutable input to a compiler. Groups and aggregates retain declaration order;
 * the condition restricts input records, and fetch requests entity-shaped data.
 *
 * @typeParam G - Group expressions with their original field types.
 * @typeParam A - Aggregate expressions with their operations and targets.
 * @typeParam F - Selected entity reference; undefined means no entity fetch.
 */
export interface Query<
  G extends readonly GroupExpression[] = readonly GroupExpression[],
  A extends readonly AggregateExpression[] = readonly AggregateExpression[],
  F extends FetchTarget | undefined = FetchTarget | undefined,
> {
  readonly condition?: Condition;
  readonly groups: G;
  readonly aggregates: A;
  readonly fetch: F extends FetchTarget ? FetchExpression<F> : undefined;
}
