import type { AggregateExpression } from './aggregate.js';
import type { GroupExpression } from './group.js';
import type { FetchTarget } from './target.js';
import { emptyState, type BuilderState } from './state.js';

const continuation: unique symbol = Symbol('builder continuation');

// An empty instantiation accepts no arguments. Other states require the private
// continuation tuple, preventing fabricated clause states through type arguments.
type Empty<W, G, A, F> = W extends false
  ? G extends readonly []
    ? A extends readonly []
      ? F extends undefined
        ? []
        : [never]
      : [never]
    : [never]
  : [never];

/** Only an empty builder is publicly constructible; advanced states are internal. */
export type BuilderArguments<
  W extends boolean,
  G extends readonly GroupExpression[],
  A extends readonly AggregateExpression[],
  F extends FetchTarget | undefined,
> = Empty<W, G, A, F> | [BuilderState, typeof continuation];

export function continuedState(
  state: BuilderState,
): [BuilderState, typeof continuation] {
  return [state, continuation];
}

export function initialState(args: readonly unknown[]): BuilderState {
  if (!args.length) {
    return emptyState();
  }

  if (args.length === 2 && args[1] === continuation) {
    return args[0] as BuilderState;
  }

  throw new Error('Start a query with new QueryBuilder()');
}
