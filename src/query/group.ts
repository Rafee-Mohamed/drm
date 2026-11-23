import { assertField, type QueryField } from '../schema/reference.js';
import { aliasOptions, type AliasOptions } from './alias.js';

/** A field whose distinct values form groups. F retains that field's value type. */
export interface GroupExpression<F extends QueryField = QueryField>
  extends AliasOptions {
  readonly kind: 'group';
  readonly field: F;
}

export type GroupInput = QueryField | GroupExpression;

/**
 * Convert each input into a group expression, preserving tuple order and field
 * types. Explicit group() expressions keep their optional aliases.
 * @typeParam I - Fields or aliased groups passed to one groupBy() call.
 */
export type GroupExpressions<I extends readonly GroupInput[]> = {
  readonly [K in keyof I]: I[K] extends QueryField
    ? GroupExpression<I[K]>
    : I[K] extends GroupExpression
      ? I[K]
      : never;
};

/** Plain fields work in groupBy(); use group() only to attach an optional alias. */
export function group<F extends QueryField>(
  field: F,
  options: AliasOptions = {},
): GroupExpression<F> {
  assertField(field);

  return Object.freeze({ kind: 'group', field, ...aliasOptions(options) });
}

export function normalizeGroups<I extends readonly GroupInput[]>(
  inputs: I,
): GroupExpressions<I> {
  const expressions = inputs.map((input) => {
    if ('kind' in input && input.kind === 'group') {
      return group(input.field, input);
    }

    return group(input as QueryField);
  });

  // map() forgets tuple positions. Each input creates exactly one expression.
  return Object.freeze(expressions) as GroupExpressions<I>;
}
