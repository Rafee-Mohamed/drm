import type { AggregateExpression } from './aggregate.js';
import type { GroupExpression } from './group.js';
import type { FetchTarget } from './target.js';
import type { QueryBuilder } from './builder.js';

/**
 * Whether a query is complete enough to produce a plan: groups, aggregates, or fetched entities.
 * A filter alone has no output, so this must be true before build() is available.
 *
 * @typeParam G - Ordered tuple of grouping expressions.
 * @typeParam A - Ordered tuple of aggregate expressions.
 * @typeParam F - Selected entity reference, or undefined before fetch().
 */
export type Complete<
  G extends readonly GroupExpression[],
  A extends readonly AggregateExpression[],
  F extends FetchTarget | undefined,
> = G extends readonly []
  ? A extends readonly []
    ? F extends undefined
      ? false
      : true
    : true
  : true;

/**
 * Used in a rest-parameter intersection to reject groupBy() or select() with no
 * arguments. An empty tuple becomes never; other inputs remain unchanged.
 * Dynamic arrays have an unknown length and are checked at runtime instead.
 */
export type NonEmpty<I extends readonly unknown[]> = I extends readonly []
  ? never
  : unknown;

/**
 * Result of select(): append the new expression types without losing their
 * positions, field types, or the query's existing clause state.
 *
 * @typeParam W - Whether where() has already been called.
 * @typeParam G - Existing grouping expressions, in declaration order.
 * @typeParam A - Existing aggregate expressions.
 * @typeParam F - Existing fetch target, or undefined.
 * @typeParam E - Expressions being appended by this call.
 */
export type AppendedAggregates<
  W extends boolean,
  G extends readonly GroupExpression[],
  A extends readonly AggregateExpression[],
  F extends FetchTarget | undefined,
  E extends readonly AggregateExpression[],
> = QueryBuilder<W, G, readonly [...A, ...E], F>;
