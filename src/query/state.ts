import type { Condition } from '../condition/condition.js';
import type { AggregateExpression } from './aggregate.js';
import type { GroupExpression } from './group.js';
import type { FetchExpression } from './query.js';

/**
 * Runtime clause state shared by all builder stages. Unlike QueryBuilder's type
 * parameters, this stores expression arrays without their individual tuple types.
 * updateState() replaces changed clauses while sharing unchanged frozen values.
 */
export interface BuilderState {
  readonly condition?: Condition;
  readonly groups: readonly GroupExpression[];
  readonly aggregates: readonly AggregateExpression[];
  readonly fetch?: FetchExpression;
}

export function emptyState(): BuilderState {
  return Object.freeze({
    groups: Object.freeze([]),
    aggregates: Object.freeze([]),
  });
}

/** Copy only the changed part; never mutate a builder already held by a caller. */
export function updateState(
  state: BuilderState,
  changes: Partial<BuilderState>,
): BuilderState {
  return Object.freeze({ ...state, ...changes });
}
