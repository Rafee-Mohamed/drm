import type { AggregateExpression } from '../query/aggregate.js';
import type { GroupExpression } from '../query/group.js';
import type { FetchExpression, FetchedEntity, Query } from '../query/query.js';
import type { AggregateValue, GroupValue } from '../query/value-types.js';

/** One grouping expression paired with its value in a returned group. */
export interface GroupResult<G extends GroupExpression = GroupExpression> {
  readonly expression: G;
  readonly value: GroupValue<G>;
}

/** One aggregate expression paired with its calculated value. */
export interface AggregateResult<
  A extends AggregateExpression = AggregateExpression,
> {
  readonly expression: A;
  readonly value: AggregateValue<A>;
}

/** Preserve group positions and the value type of each individual field. */
export type GroupResults<G extends readonly GroupExpression[]> = {
  readonly [K in keyof G]: GroupResult<G[K]>;
};

/** Preserve calculation positions, including nullable averages/minima/maxima. */
export type AggregateResults<A extends readonly AggregateExpression[]> = {
  readonly [K in keyof A]: AggregateResult<A[K]>;
};

/** Infer fetched records from the entity selected by fetch(). */
export type FetchResult<F> =
  F extends FetchExpression<infer T>
    ? {
        readonly target: T;
        readonly records: readonly FetchedEntity<T>[];
      }
    : undefined;

/**
 * One final group, with values in query declaration order. Without grouping,
 * the result has one row with an empty groups tuple. With grouping, each row
 * represents one combination of group values. Fetch limits apply to each row.
 * @typeParam Q - Completed query whose expressions determine the row's types.
 */
export interface ResultRow<Q extends Query> {
  readonly groups: GroupResults<Q['groups']>;
  readonly aggregates: AggregateResults<Q['aggregates']>;
  readonly fetch: FetchResult<Q['fetch']>;
}

/**
 * Database-independent answer to a query. Expressions identify returned values;
 * optional aliases remain available on those expressions. Filters affect which
 * records contribute, but do not introduce result fields.
 * @typeParam Q - Original query, retained so its result remains fully inferable.
 */
export interface QueryResult<Q extends Query> {
  readonly query: Q;
  readonly rows: readonly ResultRow<Q>[];
}
