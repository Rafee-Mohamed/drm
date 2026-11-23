import type { Condition } from '../condition/condition.js';
import { buildQuery } from './build-query.js';
import {
  initialState,
  continuedState,
  type BuilderArguments,
} from './initial-state.js';
import {
  count,
  sum,
  avg,
  min,
  max,
  snapshotAggregate,
  type AggregateExpression,
} from './aggregate.js';
import type { AliasOptions } from './alias.js';
import {
  normalizeGroups,
  type GroupExpression,
  type GroupExpressions,
  type GroupInput,
} from './group.js';
import type { Query } from './query.js';
import type { AppendedAggregates, Complete, NonEmpty } from './query-types.js';
import { snapshotCondition } from './snapshot-condition.js';
import { updateState, type BuilderState } from './state.js';
import {
  assertFetchTarget,
  type CountTarget,
  type FetchTarget,
  type NumericField,
} from './target.js';
import { validateState } from './validate-state.js';

/**
 * Build a query incrementally. Each method returns a new builder whose
 * type records the clauses selected so far; the original builder can be reused.
 * build() produces an immutable Query containing only the completed request.
 *
 * @typeParam W - True after where(); prevents a second where() call.
 * @typeParam G - Ordered tuple of groups, retaining each field's type.
 * @typeParam A - Ordered tuple of aggregates and their target types.
 * @typeParam F - Entity reference selected by fetch(), or undefined.
 *
 * For example, fetch(order) changes F to the order reference type, while where()
 * changes W from false to true. G and A grow as expressions are appended.
 */
export class QueryBuilder<
  W extends boolean = false,
  G extends readonly GroupExpression[] = readonly [],
  A extends readonly AggregateExpression[] = readonly [],
  F extends FetchTarget | undefined = undefined,
> {
  // This marker makes clause states distinct to TypeScript. The explicit this
  // parameters below restrict which state can call each method. It emits no data.
  declare protected readonly types: {
    where: W;
    groups: G;
    aggregates: A;
    fetch: F;
  };

  private readonly state: BuilderState;

  constructor(...args: BuilderArguments<W, G, A, F>) {
    this.state = initialState(args);
    Object.freeze(this);
  }

  // Each clause supplies the next type state through its return type. At runtime,
  // unchanged frozen clauses are shared and only the changed clauses are copied.
  private next<
    NW extends boolean,
    NG extends readonly GroupExpression[],
    NA extends readonly AggregateExpression[],
    NF extends FetchTarget | undefined,
  >(changes: Partial<BuilderState>): QueryBuilder<NW, NG, NA, NF> {
    const state = updateState(this.state, changes);

    validateState(state);

    return new QueryBuilder<NW, NG, NA, NF>(...continuedState(state));
  }

  /** Set the filter once. Use and(), or(), and not() for combined conditions. */
  where(
    this: QueryBuilder<false, G, A, F>,
    condition: Condition,
  ): QueryBuilder<true, G, A, F> {
    if (this.state.condition !== undefined) {
      throw new Error(
        'where() can only be called once; combine conditions with and()/or()',
      );
    }

    return this.next({ condition: snapshotCondition(condition) });
  }

  /** Repeated calls append to the same ordered list; they do not reset grouping. */
  groupBy<const I extends readonly GroupInput[]>(
    ...inputs: I & NonEmpty<I>
  ): QueryBuilder<W, readonly [...G, ...GroupExpressions<I>], A, F> {
    if (!inputs.length) {
      throw new Error('groupBy() requires at least one field');
    }

    const groups = Object.freeze([
      ...this.state.groups,
      ...normalizeGroups(inputs),
    ]);

    return this.next({ groups });
  }

  /** Append aggregates in result order; select() does not project entity fields. */
  select<const E extends readonly AggregateExpression[]>(
    ...expressions: E & NonEmpty<E>
  ): AppendedAggregates<W, G, A, F, E> {
    if (!expressions.length) {
      throw new Error('select() requires at least one aggregate');
    }

    const added = expressions.map(snapshotAggregate);
    const aggregates = Object.freeze([...this.state.aggregates, ...added]);

    return this.next({ aggregates });
  }

  /** Count entities, or populated values when the target is a field. */
  count<T extends CountTarget>(target: T, options: AliasOptions = {}) {
    return this.select(count(target, options));
  }

  /** Sum populated numeric values; an empty input produces zero. */
  sum<T extends NumericField>(target: T, options: AliasOptions = {}) {
    return this.select(sum(target, options));
  }

  /** Average populated numeric values; an empty input produces null. */
  avg<T extends NumericField>(target: T, options: AliasOptions = {}) {
    return this.select(avg(target, options));
  }

  /** Find the smallest numeric value, or null for an empty input. */
  min<T extends NumericField>(target: T, options: AliasOptions = {}) {
    return this.select(min(target, options));
  }

  /** Find the largest numeric value, or null for an empty input. */
  max<T extends NumericField>(target: T, options: AliasOptions = {}) {
    return this.select(max(target, options));
  }

  /** Fetch the named entity, whether accessed directly or through relationships. */
  fetch<T extends FetchTarget>(
    this: QueryBuilder<W, G, A, undefined>,
    target: T,
  ): QueryBuilder<W, G, A, T> {
    if (this.state.fetch) {
      throw new Error('fetch() can only name one target');
    }

    assertFetchTarget(target);

    return this.next({ fetch: Object.freeze({ target }) });
  }

  /** Limits returned entities only. With groups, this applies per final group. */
  limit(
    this: F extends FetchTarget ? QueryBuilder<W, G, A, F> : never,
    size: number,
  ): QueryBuilder<W, G, A, F> {
    if (!this.state.fetch) {
      throw new Error('limit() requires a fetch target');
    }

    if (!Number.isSafeInteger(size) || size < 0) {
      throw new Error('A fetch limit must be a non-negative safe integer');
    }

    return this.next({
      fetch: Object.freeze({ ...this.state.fetch, limit: size }),
    });
  }

  /**
   * Capture the request for compilation. Requires at least one output clause;
   * building a plan does not contact a database or execute the query.
   */
  build(
    this: Complete<G, A, F> extends true ? QueryBuilder<W, G, A, F> : never,
  ): Query<G, A, F> {
    return buildQuery<G, A, F>(this.state);
  }
}
