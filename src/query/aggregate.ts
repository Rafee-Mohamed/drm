import { aliasOptions, type AliasOptions } from './alias.js';
import {
  assertCountTarget,
  assertNumericField,
  type CountTarget,
  type NumericField,
} from './target.js';

export type AggregateOperation = 'count' | 'sum' | 'avg' | 'min' | 'max';

/**
 * A calculation to perform on a field or entity.
 * @typeParam O - Operation literal, used to infer the result's value type.
 * @typeParam T - Target reference, preserving the field or entity being measured.
 */
export interface AggregateExpression<
  O extends AggregateOperation = AggregateOperation,
  T extends CountTarget = CountTarget,
> extends AliasOptions {
  readonly kind: 'aggregate';
  readonly operation: O;
  readonly target: T;
}

/** Count matching entities or populated field values; null values do not count. */
export function count<T extends CountTarget>(
  target: T,
  options: AliasOptions = {},
): AggregateExpression<'count', T> {
  assertCountTarget(target);

  return Object.freeze({
    kind: 'aggregate',
    operation: 'count',
    target,
    ...aliasOptions(options),
  });
}

function numericAggregate<O extends Exclude<AggregateOperation, 'count'>>(
  operation: O,
) {
  return function <F extends NumericField>(
    target: F,
    options: AliasOptions = {},
  ): AggregateExpression<O, F> {
    assertNumericField(target);

    return Object.freeze({
      kind: 'aggregate',
      operation,
      target,
      ...aliasOptions(options),
    });
  };
}

/** Sum numeric values; an empty input has a sum of zero. */
export const sum = numericAggregate('sum');
/** Average numeric values; an empty input has no value (null). */
export const avg = numericAggregate('avg');
/** Smallest numeric value, or null when there are no values. */
export const min = numericAggregate('min');
/** Largest numeric value, or null when there are no values. */
export const max = numericAggregate('max');

/** Revalidate manually assembled expressions and snapshot their alias metadata. */
export function snapshotAggregate<E extends AggregateExpression>(
  expression: E,
): E {
  if (!expression || expression.kind !== 'aggregate') {
    throw new Error('select() requires aggregate expressions');
  }

  const { operation, target } = expression;

  if (operation === 'count') {
    return count(target, expression) as E;
  }

  if (!['sum', 'avg', 'min', 'max'].includes(operation)) {
    throw new Error(`Unknown aggregate operation: ${String(operation)}`);
  }

  return numericAggregate(operation)(target as NumericField, expression) as E;
}
