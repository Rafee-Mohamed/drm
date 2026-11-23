import type { AggregateExpression } from './aggregate.js';
import type { GroupExpression } from './group.js';
import type { Query } from './query.js';
import type { BuilderState } from './state.js';
import type { FetchTarget } from './target.js';
import { assertComplete } from './validate-state.js';

/** Freeze the public value at the boundary between runtime state and typed tuples. */
export function buildQuery<
  G extends readonly GroupExpression[],
  A extends readonly AggregateExpression[],
  F extends FetchTarget | undefined,
>(state: BuilderState): Query<G, A, F> {
  assertComplete(state);
  const query = Object.freeze({
    ...(state.condition ? { condition: state.condition } : {}),
    groups: state.groups,
    aggregates: state.aggregates,
    fetch: state.fetch,
  });

  // The builder preserves expression order and the fetch target across every
  // state transition. The erased runtime representation does not encode tuples.
  return query as Query<G, A, F>;
}
