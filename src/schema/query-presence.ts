import type { FieldType } from './field-type.js';
import type { FieldOptions } from './field.js';
import type { OperandValue } from './model.js';
import type { QueryField, referenceMetadata } from './reference.js';

/** Track missing parents separately from the field's own nullability. */
export type AbsentParent<O, P extends boolean> = P extends true
  ? true
  : O extends { optional: true } | { nullable: true }
    ? true
    : false;

/**
 * Literal presence metadata makes nullable group keys inferable from the schema.
 * T is the primitive kind, O its presence options, A the primitive-array marker,
 * and P whether an ancestor can be absent. Empty arrays can form missing buckets.
 */
export type FieldReference<
  T extends FieldType,
  O extends FieldOptions,
  A extends boolean,
  P extends boolean,
> = QueryField<OperandValue<T, O> | (P extends true ? null : never), T> & {
  readonly [referenceMetadata]: {
    readonly array: A;
    readonly optional: P extends true
      ? true
      : O extends { optional: true }
        ? true
        : false;
  };
};
