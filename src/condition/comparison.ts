import { FieldType } from '../schema/field-type.js';
import {
  referenceMetadata,
  type FieldValue,
  type QueryField,
} from '../schema/reference.js';
import type { ComparisonCondition, ComparisonOperator } from './condition.js';
import { captureValue } from './value.js';

/** Only numeric and date fields support gt/gte/lt/lte; null is not an operand. */
export type OrderedField =
  | QueryField<number | null, FieldType.INT | FieldType.FLOAT>
  | QueryField<Date | null, FieldType.DATE>;

// Infer the operand from the field alone. NoInfer prevents an incompatible
// value from widening the accepted field type during generic inference.
function equality(op: 'eq' | 'not_eq') {
  return function <F extends QueryField>(
    field: F,
    value: NoInfer<FieldValue<F>>,
  ): ComparisonCondition {
    return Object.freeze({
      kind: 'comparison',
      op,
      field,
      value: captureValue(field, value),
    });
  };
}

function ordered(op: Exclude<ComparisonOperator, 'eq' | 'not_eq'>) {
  return function <F extends OrderedField>(
    field: F,
    value: NoInfer<NonNullable<FieldValue<F>>>,
  ): ComparisonCondition {
    const captured = captureValue(field, value);
    const type = field[referenceMetadata].type;

    if (![FieldType.INT, FieldType.FLOAT, FieldType.DATE].includes(type)) {
      throw new Error('Ordered comparisons require numeric or date fields');
    }

    if (captured === null) {
      throw new Error('Ordered comparisons cannot use null');
    }

    return Object.freeze({ kind: 'comparison', op, field, value: captured });
  };
}

/** Equality with an operand of the field's declared type; nullable fields accept null. */
export const eq = equality('eq');
/** Inequality with the same operand restrictions as eq(). */
export const notEq = equality('not_eq');
/** Strictly greater than a numeric or date operand. */
export const gt = ordered('gt');
/** Greater than or equal to a numeric or date operand. */
export const gte = ordered('gte');
/** Strictly less than a numeric or date operand. */
export const lt = ordered('lt');
/** Less than or equal to a numeric or date operand. */
export const lte = ordered('lte');
